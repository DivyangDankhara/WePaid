import { parseAmountOrThrow } from "@wepaid/core/application/amount";
import type { UserContext } from "@wepaid/core/application/context";
import { badRequest, conflict, forbidden, notFound, parseOrThrow, tooManyAttempts } from "@wepaid/core/application/errors";
import type {
  BalanceSource,
  GroupWithMembers,
  Participant,
  Repositories,
  SettlementFilters,
  SettlementWithRefs,
  SharedExpenseFilters,
  SharedExpenseWithRefs,
} from "@wepaid/core/application/ports/repositories";
import { friendRequestInput, groupInput, settlementInput, sharedExpenseInput } from "@wepaid/core/application/validation";
import {
  applyOutsideBalance,
  balanceList,
  edgesFor,
  isSquare,
  netByCounterparty,
  totalsByCurrency,
  type CurrencyAmount,
  type CurrencyBalance,
  type CurrencyTotals,
} from "@wepaid/core/domain/balances";
import { isValidMonthKey } from "@wepaid/core/domain/dates";
import type { FriendGroup, Friendship, Settlement, SharedExpense } from "@wepaid/core/domain/entities";
import { checkShares, remainderOrder, splitEquallyBy } from "@wepaid/core/domain/split";

/**
 * Friends, groups, shared expenses and settlements.
 *
 * Two rules run through everything here:
 *
 *  1. **Consent.** You can only put someone on an expense if they are an
 *     accepted friend or a member of your household. Nobody can create a
 *     financial record naming a stranger.
 *  2. **Containment.** A shared expense is visible only to the people on it.
 *     It never reaches household totals, even when everyone on it happens to
 *     live in the same house — that is the whole point of the feature.
 */

export type { CurrencyAmount, CurrencyTotals };

/**
 * Anyone you stand in a balance with. Housemates have no friendship row, so
 * `friendshipId` is null for them — there is nothing to un-friend.
 *
 * `balances` holds one signed figure per currency (positive: they owe you),
 * non-zero entries only — an empty list means you are square. Currencies are
 * never added together.
 */
export type FriendWithBalance = Participant & { balances: CurrencyAmount[]; friendshipId: string | null; since: Date | null };

export type FriendsOverview = {
  /** The viewer's own currency — the default for new expenses and settlements. */
  currency: string;
  /** One row per currency with anything outstanding; empty when everything is square. */
  totals: CurrencyTotals[];
  friends: FriendWithBalance[];
  incoming: Awaited<ReturnType<Repositories["friends"]["listIncomingRequests"]>>;
  outgoing: Awaited<ReturnType<Repositories["friends"]["listOutgoingRequests"]>>;
  /** `balances`: your net position inside each group, per currency. Members carry emails only for your friends. */
  groups: (GroupWithMembers & { memberCount: number; balances: CurrencyAmount[] })[];
};

/**
 * One page of history: the newest `limit` expenses and the newest `limit`
 * settlements after skipping `offset` of each. Balances are always computed
 * over the full history, whatever page is shown.
 */
export type HistoryPage = { limit?: number; offset?: number };

/** Paging flags on a ledger or group view. `hasMore` is true when either list has more. */
export type HistoryPaging = { hasMore: boolean; hasMoreExpenses: boolean; hasMoreSettlements: boolean };

export const HISTORY_PAGE_SIZE = 50;
/** The web screens grow one window with "Show older"; the HTTP API caps a page at 500 itself. */
const MAX_HISTORY_PAGE = 2000;

export type FriendLedger = HistoryPaging & {
  friend: Participant;
  /**
   * True when they are a friend or housemate, so a new expense can name them.
   * False for someone you only share history with (an ex-friend, a former
   * housemate, a friend-of-a-friend from a group dinner): you can still see
   * and settle the balance, but not add to it.
   */
  canShare: boolean;
  /** The viewer's own currency — the settle-up default when nothing is outstanding. */
  currency: string;
  balances: CurrencyAmount[];
  expenses: SharedExpenseWithRefs[];
  settlements: SettlementWithRefs[];
};

export type GroupView = HistoryPaging & {
  group: GroupWithMembers;
  expenses: SharedExpenseWithRefs[];
  settlements: SettlementWithRefs[];
  /** Your position in this group only, one row per currency. */
  totals: CurrencyTotals[];
  /** Every other member and where you stand with them inside this group. */
  balances: (Participant & { balances: CurrencyAmount[] })[];
};

/** `/balances`: headline totals plus `{ [userId]: { [currency]: minor } }`. */
export type BalancesSummary = {
  totals: CurrencyTotals[];
  byUser: Record<string, Record<string, number>>;
};

/**
 * Sort key for the people list: how far out you are in your own currency.
 * Amounts in other currencies do not compare with it, so they only count as
 * "something outstanding" — enough to rank above someone who is square.
 */
function weight(f: FriendWithBalance, currency: string) {
  const own = f.balances.find((b) => b.currency === currency);
  return own ? Math.abs(own.amountMinor) : f.balances.length > 0 ? 1 : 0;
}

type ExpenseData = ReturnType<typeof sharedExpenseInput.parse>;

/**
 * Ids and flags reach these functions from server actions exactly as the
 * client sent them. Anything that is not a plain id cannot name a record, so
 * it is simply "not found" — never a crash further down.
 */
const isId = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 200;

/** Friend requests by email per person: 30 an hour. */
export const FRIEND_LOOKUPS = { windowMs: 60 * 60 * 1000, max: 30 };
/** After a decline, the sender can't ask that person again for 30 days (they can still be asked by them). */
export const DECLINE_COOLDOWN = { windowMs: 30 * 24 * 60 * 60 * 1000, max: 1 };
const declinedKey = (requesterId: string, declinerId: string) => `friend-declined:${requesterId}:${declinerId}`;

export function createFriendUseCases(repos: Repositories) {
  /** Friendships are stored once per pair, keyed by the sorted ids. */
  const pair = (a: string, b: string) => (a < b ? { userAId: a, userBId: b } : { userAId: b, userBId: a });

  /** The ledger currency for a user: their personal profile is the source of truth. */
  async function currencyOf(userId: string) {
    const membership = await repos.members.findActiveByUser(userId);
    const profile = await repos.personal.ensureProfile(userId, membership?.household.currency ?? "INR");
    return profile.currency;
  }

  async function participantsOf(userId: string) {
    return repos.friends.listParticipants(userId);
  }

  /**
   * Group rosters arrive without emails; put back the ones the viewer already
   * has — their friends' — so a group never tells you a stranger's address.
   */
  function withFriendEmails<G extends GroupWithMembers>(group: G, participants: Participant[]): G {
    const emailOf = new Map(participants.filter((p) => p.email).map((p) => [p.userId, p.email]));
    return { ...group, members: group.members.map((m) => ({ ...m, email: emailOf.get(m.userId) ?? null })) };
  }

  /** Throws unless every id is someone the caller is allowed to name. */
  async function assertAllowed(userId: string, ids: string[]) {
    const allowed = new Set((await participantsOf(userId)).map((p) => p.userId));
    allowed.add(userId);
    const stranger = ids.find((id) => !allowed.has(id));
    if (stranger) throw badRequest("You can only share with your friends or household members", { participants: ["Not in your friends list"] });
  }

  /**
   * Someone you may look at and settle with: anyone you could put on a new
   * expense, plus anyone you already share history with — a friend you have
   * since removed, a housemate who moved out, or the non-friend a mutual friend
   * put on the same dinner. Money that exists must always be settleable, even
   * where a *new* expense would need consent first.
   */
  async function counterpartyOf(userId: string, otherId: string): Promise<{ person: Participant; canShare: boolean } | null> {
    if (otherId === userId) return null;
    const known = (await participantsOf(userId)).find((p) => p.userId === otherId);
    if (known) return { person: known, canShare: true };
    if (!(await repos.friends.hasSharedHistory(userId, otherId))) return null;
    const [person] = await repos.friends.findUsers([otherId]);
    return person ? { person, canShare: false } : null;
  }

  async function balancesFor(userId: string) {
    const source = await repos.friends.balanceSource(userId);
    return netByCounterparty(edgesFor(source.expenses, source.settlements), userId);
  }

  /** A page of expenses and settlements, newest first — see `HistoryPage`. */
  async function history(userId: string, filters: { withUserId?: string; groupId?: string }, page: HistoryPage = {}) {
    const limit = Math.min(Math.max(Math.trunc(page.limit ?? HISTORY_PAGE_SIZE), 1), MAX_HISTORY_PAGE);
    const offset = Math.max(Math.trunc(page.offset ?? 0), 0);
    const [expenses, settlements] = await Promise.all([
      repos.friends.listExpenses(userId, { ...filters, limit: limit + 1, offset }),
      repos.friends.listSettlements(userId, { ...filters, limit: limit + 1, offset }),
    ]);
    const hasMoreExpenses = expenses.length > limit;
    const hasMoreSettlements = settlements.length > limit;
    return {
      expenses: expenses.slice(0, limit),
      settlements: settlements.slice(0, limit),
      hasMore: hasMoreExpenses || hasMoreSettlements,
      hasMoreExpenses,
      hasMoreSettlements,
    };
  }

  /** A group you are in; any other id — including a real group you are not in — is not found. */
  async function memberGroup(ctx: UserContext, id: string) {
    const group = isId(id) ? await repos.friends.findGroup(id) : null;
    if (!group || !group.members.some((m) => m.userId === ctx.userId)) throw notFound("Group");
    return group;
  }

  /** `{ [currency]: minor }` for the API. */
  const asRecord = (balance: CurrencyBalance | undefined): Record<string, number> => Object.fromEntries(balance ?? []);

  /** Balances limited to one group — the "who owes whom on this trip" view. */
  function groupBalances(source: BalanceSource, userId: string, groupId: string) {
    const expenses = source.expenses.filter((e) => e.groupId === groupId);
    const settlements = source.settlements.filter((s) => s.groupId === groupId);
    return netByCounterparty(edgesFor(expenses, settlements), userId);
  }

  /**
   * Your balance with each person inside each of your groups, net of what the two of you settled or
   * spent outside any group (see `applyOutsideBalance`), so a group never asks for money already paid
   * on the person's page. `source` is everything you are on (`balanceSource(userId)`).
   */
  function groupBalancesNetOfOutside(source: BalanceSource, userId: string): Map<string, Map<string, CurrencyBalance>> {
    const overall = netByCounterparty(edgesFor(source.expenses, source.settlements), userId);
    const groupIds = [...new Set([...source.expenses, ...source.settlements].map((r) => r.groupId).filter((g): g is string => !!g))];
    const raw = new Map(groupIds.map((g) => [g, groupBalances(source, userId, g)]));
    const result = new Map<string, Map<string, CurrencyBalance>>(groupIds.map((g) => [g, new Map()]));
    const people = new Set([...raw.values()].flatMap((net) => [...net.keys()]));
    for (const other of people) {
      const byGroup = new Map(groupIds.filter((g) => raw.get(g)!.has(other)).map((g) => [g, raw.get(g)!.get(other)!]));
      for (const [g, balance] of applyOutsideBalance(overall.get(other), byGroup)) {
        if (balance.size > 0) result.get(g)!.set(other, balance);
      }
    }
    return result;
  }

  /** You may read an expense only if you are on it. */
  async function readableExpense(ctx: UserContext, id: string) {
    if (!isId(id)) throw notFound("Expense");
    const expense = await repos.friends.findExpense(id);
    if (!expense) throw notFound("Expense");
    const onIt = expense.paidByUserId === ctx.userId || expense.shares.some((s) => s.userId === ctx.userId);
    if (!onIt) throw notFound("Expense");
    return expense;
  }

  /**
   * Turn validated input into share rows that always add up to the amount.
   * Equal mode computes every share server-side; exact mode is checked against
   * the total so the books can never go out by a paisa.
   */
  function sharesFor(data: ExpenseData, amountMinor: number) {
    const ids = data.participants.map((p) => p.userId);

    if (data.splitMode === "equal") {
      const by = splitEquallyBy(amountMinor, remainderOrder(ids, data.paidByUserId));
      return ids.map((userId) => ({ userId, shareMinor: by[userId] }));
    }

    // Someone can carry nothing (the payer treating the others), so zero is a valid share.
    const shares = data.participants.map((p) => ({
      userId: p.userId,
      shareMinor: parseAmountOrThrow(p.amount ?? "", data.currency, "participants", { allowZero: true }),
    }));
    const check = checkShares(amountMinor, shares);
    if (!check.ok) {
      const short = -check.difference;
      throw badRequest(
        check.reason === "negative"
          ? "Shares cannot be negative"
          : short > 0
            ? "The shares do not add up to the total yet"
            : "The shares add up to more than the total",
        { participants: ["Shares must add up to the total"] },
      );
    }
    return shares;
  }

  /**
   * The rules every shared expense obeys, on create and on edit alike:
   *   - nobody is on it twice, you are on it, and whoever paid is on it;
   *   - everyone *newly* named is your friend or housemate (consent);
   *   - a group expense sits in a real group you belong to, with only its members on it.
   *
   * On an edit, people who are already on the expense may stay even if the
   * editor is not friends with them — fixing a typo must never drop someone —
   * and an expense already in a group keeps members who have since left it.
   */
  async function validateExpense(ctx: UserContext, data: ExpenseData, existing?: SharedExpenseWithRefs) {
    const ids = data.participants.map((p) => p.userId);
    if (new Set(ids).size !== ids.length) throw badRequest("Someone is on this expense twice", { participants: ["Listed twice"] });
    if (!ids.includes(ctx.userId)) {
      throw badRequest(existing ? "You cannot remove yourself from an expense" : "You have to be on an expense you create", {
        participants: ["Include yourself"],
      });
    }
    if (!ids.includes(data.paidByUserId)) {
      throw badRequest("The payer has to be on the expense", { paidByUserId: ["Payer must be a participant"] });
    }

    const already = new Set(existing ? [existing.paidByUserId, ...existing.shares.map((s) => s.userId)] : []);
    await assertAllowed(
      ctx.userId,
      ids.filter((id) => !already.has(id)),
    );

    if (existing) {
      // Anyone on an expense may correct its amount, date or split, but only whoever paid for it (or
      // created it) may take other people off it or say someone else paid: otherwise someone who owes
      // could drop the person they owe, or point the debt at a person who never agreed to share.
      const steward = ctx.userId === existing.paidByUserId || ctx.userId === existing.createdByUserId;
      const dropped = [...already].filter((id) => !ids.includes(id));
      if (dropped.length > 0 && !steward) {
        throw forbidden("Only whoever paid for this expense can take people off it");
      }
      if (data.paidByUserId !== existing.paidByUserId) {
        if (!steward) throw forbidden("Only whoever paid for this expense can change who paid");
        // The new payer is owed by everyone else on it, so they must be able to share with each of them.
        await assertAllowed(
          data.paidByUserId,
          ids.filter((id) => id !== data.paidByUserId),
        );
      }
    }

    const groupId = data.groupId || null;
    if (groupId) {
      const group = await repos.friends.findGroup(groupId);
      const unchanged = !!existing && existing.groupId === groupId;
      const inGroup = (userId: string) => !!group?.members.some((m) => m.userId === userId);
      // A group you are not in looks exactly like one that does not exist.
      if (!group || (!unchanged && !inGroup(ctx.userId))) throw notFound("Group");
      const outsider = ids.find((id) => !inGroup(id) && !(unchanged && already.has(id)));
      if (outsider) throw badRequest("Everyone on a group expense must be in the group", { participants: ["Not in this group"] });
      // Checked again inside the write: someone may be removed from the group meanwhile.
      const mustBeMembers = ids.filter((id) => !(unchanged && already.has(id)));
      return { groupId, guard: (members: string[]) => assertStillInGroup(members, mustBeMembers) };
    }
    return { groupId, guard: undefined };
  }

  function assertStillInGroup(members: string[], ids: string[]) {
    if (ids.some((id) => !members.includes(id))) {
      throw conflict("Someone left the group while this was being saved. Check who is on it and try again");
    }
  }

  /** Ask `otherUserId` to be friends, or accept their pending request if they asked first. */
  async function sendRequest(ctx: UserContext, otherUserId: string): Promise<{ status: "sent" | "accepted" }> {
    // A declined request holds for a while: the person who said no isn't asked again and again.
    const declined = declinedKey(ctx.userId, otherUserId);
    const theyAskedFirst = (await repos.friends.findFriendship(ctx.userId, otherUserId))?.requestedByUserId === otherUserId;
    if (!theyAskedFirst && (await repos.limits.blocked(declined, DECLINE_COOLDOWN))) {
      throw tooManyAttempts("They declined your last request. You can ask again in a few weeks.", await repos.limits.retryAfterSeconds(declined, DECLINE_COOLDOWN));
    }
    const other = { userId: otherUserId };
    /** A row already exists for the pair: work out what this request means against it. */
    const resolve = async (existing: Friendship): Promise<{ status: "sent" | "accepted" }> => {
      if (existing.status === "accepted") throw conflict("You are already friends");
      // They asked first — treat this as accepting rather than a duplicate request.
      if (existing.requestedByUserId !== ctx.userId) {
        await repos.friends.acceptFriendship(existing.id);
        return { status: "accepted" };
      }
      throw conflict("You have already sent them a request");
    };

    const existing = await repos.friends.findFriendship(ctx.userId, other.userId);
    if (existing) return resolve(existing);

    const created = await repos.friends.createFriendship({ ...pair(ctx.userId, other.userId), requestedByUserId: ctx.userId });
    if (created) return { status: "sent" };
    // Their request landed between our check and our insert — the same as them asking first.
    const crossed = await repos.friends.findFriendship(ctx.userId, other.userId);
    if (!crossed) throw conflict("That request changed while we were sending it — try again");
    return resolve(crossed);
  }

  return {
    // --- Friendships ---------------------------------------------------------

    /** Everything the Friends screen needs, in one call. */
    async overview(ctx: UserContext): Promise<FriendsOverview> {
      const [currency, friends, participants, incoming, outgoing, groups, source] = await Promise.all([
        currencyOf(ctx.userId),
        repos.friends.listFriends(ctx.userId),
        participantsOf(ctx.userId),
        repos.friends.listIncomingRequests(ctx.userId),
        repos.friends.listOutgoingRequests(ctx.userId),
        repos.friends.listGroups(ctx.userId),
        repos.friends.balanceSource(ctx.userId),
      ]);
      const net = netByCounterparty(edgesFor(source.expenses, source.settlements), ctx.userId);
      const groupNets = groupBalancesNetOfOutside(source, ctx.userId);
      const friendshipOf = new Map(friends.map((f) => [f.userId, f]));

      /**
       * Everyone worth listing: accepted friends, plus anyone else you actually
       * owe or are owed — a housemate you split a dinner with has no friendship
       * row, and leaving them out would show a total with no line to explain it.
       */
      const listed: FriendWithBalance[] = participants
        .filter((p) => friendshipOf.has(p.userId) || !isSquare(net.get(p.userId)))
        .map((p) => ({
          ...p,
          balances: balanceList(net.get(p.userId), currency),
          friendshipId: friendshipOf.get(p.userId)?.friendshipId ?? null,
          since: friendshipOf.get(p.userId)?.since ?? null,
        }));

      /**
       * Someone you have since un-friended, a housemate who moved out, or a
       * friend-of-a-friend from a group dinner can still leave a balance
       * behind. Looked up in one query, however many there are.
       */
      const known = new Set(listed.map((p) => p.userId));
      const others = await repos.friends.findUsers([...net.keys()].filter((userId) => !known.has(userId)));
      for (const u of others) {
        listed.push({ ...u, balances: balanceList(net.get(u.userId), currency), friendshipId: null, since: null });
      }

      return {
        currency,
        totals: totalsByCurrency(net, currency),
        friends: listed.sort((a, b) => weight(b, currency) - weight(a, currency) || a.name.localeCompare(b.name)),
        incoming,
        outgoing,
        groups: groups.map((g) => ({
          ...withFriendEmails(g, participants),
          memberCount: g.members.length,
          balances: totalsByCurrency(groupNets.get(g.id) ?? new Map(), g.currency)
            .filter((t) => t.net !== 0)
            .map((t) => ({ currency: t.currency, amountMinor: t.net })),
        })),
      };
    },

    listFriends: (ctx: UserContext) => repos.friends.listFriends(ctx.userId),

    /** You, as you appear on a shared expense: your household colour if you have one, else your identity colour. */
    async self(ctx: UserContext): Promise<Participant> {
      const [membership, [me]] = await Promise.all([repos.members.findActiveByUser(ctx.userId), repos.friends.findUsers([ctx.userId])]);
      return { userId: ctx.userId, name: ctx.user.name, email: ctx.user.email, color: membership?.color ?? me?.color ?? "#8a8a8a", viaHousehold: false };
    },

    /** The viewer's own currency — what a new shared expense, group or settlement defaults to. */
    defaultCurrency: (ctx: UserContext) => currencyOf(ctx.userId),

    /** For the badge in the app shell: friend requests waiting for this user. */
    incomingRequestCount: async (ctx: UserContext) => (await repos.friends.listIncomingRequests(ctx.userId)).length,
    listParticipants: (ctx: UserContext) => participantsOf(ctx.userId),

    /** Invite by email. The other person must already have an account. */
    async requestFriend(ctx: UserContext, input: unknown): Promise<{ status: "sent" | "accepted" }> {
      const { email } = parseOrThrow(friendRequestInput, input);
      if (email === ctx.user.email.toLowerCase()) throw badRequest("That is your own email", { email: ["You cannot add yourself"] });
      // The answer says whether an email has an account, so lookups are counted: enough for a person
      // adding their friends, far too slow for checking a list of addresses.
      const lookups = `friend-lookup:${ctx.userId}`;
      if (!(await repos.limits.hit(lookups, FRIEND_LOOKUPS))) {
        throw tooManyAttempts("Too many friend requests at once. Wait a while and try again.", await repos.limits.retryAfterSeconds(lookups, FRIEND_LOOKUPS));
      }

      const other = await repos.friends.findUserByEmail(email);
      if (!other) throw badRequest("Nobody is using WePaid with that email yet", { email: ["No account with that email"] });

      return sendRequest(ctx, other.userId);
    },

    /**
     * Ask someone you already share history with (an ex-friend, someone from a group) to be friends,
     * from their page, where their email isn't shown. Only for such a person: a stranger's id is 404.
     */
    async requestFriendById(ctx: UserContext, userId: string): Promise<{ status: "sent" | "accepted" }> {
      const counterparty = isId(userId) && userId !== ctx.userId ? await counterpartyOf(ctx.userId, userId) : null;
      if (!counterparty) throw notFound("Person");
      return sendRequest(ctx, userId);
    },

    async respondToRequest(ctx: UserContext, friendshipId: string, accept: boolean): Promise<void> {
      if (typeof accept !== "boolean") throw badRequest("Accept or decline the request", { accept: ["Must be true or false"] });
      const f = isId(friendshipId) ? await repos.friends.findFriendshipById(friendshipId) : null;
      if (!f || (f.userAId !== ctx.userId && f.userBId !== ctx.userId)) throw notFound("Request");
      if (f.status === "accepted") throw conflict("That request was already accepted");
      // Only the person who *received* the request may accept it.
      if (f.requestedByUserId === ctx.userId) throw forbidden("You cannot accept your own request");
      if (accept) await repos.friends.acceptFriendship(f.id);
      else {
        await repos.friends.deleteFriendship(f.id);
        await repos.limits.hit(declinedKey(f.requestedByUserId, ctx.userId), DECLINE_COOLDOWN);
      }
    },

    /** Cancel a request you sent, or remove an accepted friend. History stays. */
    async removeFriend(ctx: UserContext, friendshipId: string): Promise<void> {
      const f = isId(friendshipId) ? await repos.friends.findFriendshipById(friendshipId) : null;
      if (!f || (f.userAId !== ctx.userId && f.userBId !== ctx.userId)) throw notFound("Friend");
      const other = f.userAId === ctx.userId ? f.userBId : f.userAId;
      const net = await balancesFor(ctx.userId);
      // Every currency has to be square — being owed ₹50 does not cancel owing $50.
      if (!isSquare(net.get(other))) throw conflict("Settle up before removing them — you still have a balance");
      await repos.friends.deleteFriendship(f.id);
    },

    // --- Per-friend ledger ---------------------------------------------------

    /** Anyone you share history with, not only current friends — see `counterpartyOf`. */
    async friendLedger(ctx: UserContext, friendUserId: string, page: HistoryPage = {}): Promise<FriendLedger> {
      const counterparty = isId(friendUserId) ? await counterpartyOf(ctx.userId, friendUserId) : null;
      if (!counterparty) throw notFound("Friend");
      const [currency, activity, net] = await Promise.all([
        currencyOf(ctx.userId),
        history(ctx.userId, { withUserId: friendUserId }, page),
        balancesFor(ctx.userId),
      ]);
      return {
        friend: counterparty.person,
        canShare: counterparty.canShare,
        currency,
        balances: balanceList(net.get(friendUserId), currency),
        ...activity,
      };
    },

    // --- Groups --------------------------------------------------------------

    async listGroups(ctx: UserContext): Promise<GroupWithMembers[]> {
      const [groups, participants] = await Promise.all([repos.friends.listGroups(ctx.userId), participantsOf(ctx.userId)]);
      return groups.map((g) => withFriendEmails(g, participants));
    },

    async getGroup(ctx: UserContext, id: string, page: HistoryPage = {}): Promise<GroupView> {
      const found = await memberGroup(ctx, id);
      // Only this group's rows, not your whole history; edges you are not on net to nothing for you.
      const [activity, source, participants] = await Promise.all([
        history(ctx.userId, { groupId: id }, page),
        repos.friends.balanceSource(ctx.userId),
        participantsOf(ctx.userId),
      ]);
      const group = withFriendEmails(found, participants);
      // Your balance with each member here, net of anything settled with them outside the group.
      const net = groupBalancesNetOfOutside(source, ctx.userId).get(id) ?? new Map<string, CurrencyBalance>();
      return {
        group,
        ...activity,
        totals: totalsByCurrency(net, group.currency),
        balances: group.members
          .filter((m) => m.userId !== ctx.userId)
          .map((m) => ({ ...m, balances: balanceList(net.get(m.userId), group.currency) })),
      };
    },

    async createGroup(ctx: UserContext, input: unknown): Promise<FriendGroup> {
      const data = parseOrThrow(groupInput, input);
      // A group of one has nobody to split with, and its "Add expense" could never be saved.
      if (data.memberIds.filter((id) => id !== ctx.userId).length === 0) {
        throw badRequest("Add at least one other person", { memberIds: ["Add at least one other person"] });
      }
      const memberIds = [...new Set(data.memberIds.filter((id) => id !== ctx.userId))];
      await assertAllowed(ctx.userId, memberIds);
      return repos.friends.createGroup(
        { name: data.name, emoji: data.emoji, currency: data.currency, createdByUserId: ctx.userId },
        [ctx.userId, ...memberIds],
      );
    },

    async updateGroup(ctx: UserContext, id: string, input: unknown): Promise<FriendGroup> {
      const group = await memberGroup(ctx, id);
      const data = parseOrThrow(groupInput, input);
      const memberIds = [...new Set(data.memberIds.filter((id) => id !== ctx.userId))];
      // Only people you are *adding* need your consent; anyone already in the group may stay.
      const current = new Set(group.members.map((m) => m.userId));
      await assertAllowed(
        ctx.userId,
        memberIds.filter((userId) => !current.has(userId)),
      );

      /**
       * Nobody may be dropped while they owe, or are owed by, *anyone* in the
       * group — not just you. Their group balance has to be square with every
       * member, in every currency, or the group's totals stop adding up.
       */
      const keeping = new Set([ctx.userId, ...memberIds]);
      const leaving = group.members.filter((m) => !keeping.has(m.userId));
      // Checked inside the write, against the balances as they are then: an expense with someone
      // being removed can't land between the check and the removal.
      const guard = (source: BalanceSource) => {
        const edges = edgesFor(source.expenses, source.settlements);
        const unsettled = leaving.find((m) => netByCounterparty(edges, m.userId).size > 0);
        if (unsettled) throw conflict(`${unsettled.name} still has a balance in this group — settle it before removing them`);
      };

      return repos.friends.updateGroup(id, { name: data.name, emoji: data.emoji, currency: data.currency }, [ctx.userId, ...memberIds], leaving.length > 0 ? guard : undefined);
    },

    async deleteGroup(ctx: UserContext, id: string): Promise<void> {
      await memberGroup(ctx, id);
      // Checked and deleted in one statement, so an expense added a moment ago is never swept away with it.
      if (!(await repos.friends.deleteGroup(id))) {
        throw conflict("This group has expenses — delete them first, or keep the group for its history");
      }
    },

    // --- Shared expenses -----------------------------------------------------

    async listExpenses(ctx: UserContext, filters: SharedExpenseFilters = {}): Promise<SharedExpenseWithRefs[]> {
      if (filters.month !== undefined && !isValidMonthKey(filters.month)) {
        throw badRequest("Pick a month as YYYY-MM", { month: ["Pick a month as YYYY-MM"] });
      }
      return repos.friends.listExpenses(ctx.userId, filters);
    },

    getExpense: (ctx: UserContext, id: string) => readableExpense(ctx, id),

    async createExpense(ctx: UserContext, input: unknown): Promise<SharedExpense> {
      const data = parseOrThrow(sharedExpenseInput, input);
      const { groupId, guard } = await validateExpense(ctx, data);
      const amountMinor = parseAmountOrThrow(data.amount, data.currency);
      return repos.friends.createExpense(
        {
          groupId,
          paidByUserId: data.paidByUserId,
          amountMinor,
          currency: data.currency,
          date: data.date,
          label: data.label || null,
          note: data.note || null,
          splitMode: data.splitMode,
          createdByUserId: ctx.userId,
        },
        sharesFor(data, amountMinor),
        guard,
      );
    },

    /**
     * Any participant can correct a shared expense's amount, date, label and split, under the same
     * rules as creating one. People already on it stay even if the editor is not their friend. Taking
     * someone else off it, or changing who paid, is for whoever paid (or created it) only.
     */
    async updateExpense(ctx: UserContext, id: string, input: unknown): Promise<SharedExpense> {
      const existing = await readableExpense(ctx, id);
      const data = parseOrThrow(sharedExpenseInput, input);
      const { groupId, guard } = await validateExpense(ctx, data, existing);
      const amountMinor = parseAmountOrThrow(data.amount, data.currency);
      return repos.friends.updateExpense(
        id,
        {
          groupId,
          paidByUserId: data.paidByUserId,
          amountMinor,
          currency: data.currency,
          date: data.date,
          label: data.label || null,
          note: data.note || null,
          splitMode: data.splitMode,
        },
        sharesFor(data, amountMinor),
        guard,
      );
    },

    async deleteExpense(ctx: UserContext, id: string): Promise<void> {
      await readableExpense(ctx, id);
      if (!(await repos.friends.deleteExpense(id))) throw notFound("Expense");
    },

    // --- Settling up ---------------------------------------------------------

    async balances(ctx: UserContext): Promise<BalancesSummary> {
      const [currency, net] = await Promise.all([currencyOf(ctx.userId), balancesFor(ctx.userId)]);
      return {
        totals: totalsByCurrency(net, currency),
        byUser: Object.fromEntries([...net].map(([userId, balance]) => [userId, asRecord(balance)])),
      };
    },

    /** Record a payment that pays a balance down. Either party can log it. */
    async settle(ctx: UserContext, input: unknown): Promise<Settlement> {
      const data = parseOrThrow(settlementInput, input);
      if (data.otherUserId === ctx.userId) throw badRequest("Pick the other person");
      // Anyone you share history with — settling needs no fresh consent, only new expenses do.
      const counterparty = await counterpartyOf(ctx.userId, data.otherUserId);
      if (!counterparty) {
        throw badRequest("You can only settle up with people you share expenses with", { otherUserId: ["Not someone you share expenses with"] });
      }

      // A settlement tagged to a group has to belong there: both of you in a group that exists.
      const groupId = data.groupId || null;
      if (groupId) {
        const group = await repos.friends.findGroup(groupId);
        const inGroup = (userId: string) => !!group?.members.some((m) => m.userId === userId);
        if (!group || !inGroup(ctx.userId)) throw notFound("Group");
        if (!inGroup(data.otherUserId)) throw badRequest("They are not in this group", { otherUserId: ["Not in this group"] });
      }

      const amountMinor = parseAmountOrThrow(data.amount, data.currency);
      const iPaid = data.direction === "iPaidThem";

      /**
       * A settlement is money changing hands, so with someone you could not put on a new expense (an
       * ex-friend, a friend-of-a-friend from a group) it may only pay down what is really outstanding:
       * the right currency, the right direction, and no more than is owed. Otherwise "I paid them"
       * would put them in debt to you with no expense they agreed to. With a friend or housemate an
       * overpayment stays possible (the form warns), as it was.
       */
      if (!counterparty.canShare) {
        const owed = (await balancesFor(ctx.userId)).get(data.otherUserId)?.get(data.currency) ?? 0; // > 0: they owe you
        const outstanding = iPaid ? -owed : owed;
        if (outstanding <= 0) {
          throw badRequest(
            iPaid ? "You don't owe them anything in this currency" : "They don't owe you anything in this currency",
            { amount: ["Nothing to settle in this currency"] },
          );
        }
        if (amountMinor > outstanding) {
          throw badRequest("That is more than is owed", { amount: ["At most what is owed"] });
        }
      }

      return repos.friends.createSettlement({
        groupId,
        fromUserId: iPaid ? ctx.userId : data.otherUserId,
        toUserId: iPaid ? data.otherUserId : ctx.userId,
        amountMinor,
        currency: data.currency,
        date: data.date,
        note: data.note || null,
        createdByUserId: ctx.userId,
      });
    },

    /** Settlements you are a party to, newest first — every one of them reachable, so any can be undone. */
    listSettlements: (ctx: UserContext, filters: SettlementFilters = {}) => repos.friends.listSettlements(ctx.userId, filters),

    async deleteSettlement(ctx: UserContext, id: string): Promise<void> {
      const s = isId(id) ? await repos.friends.findSettlement(id) : null;
      if (!s || (s.fromUserId !== ctx.userId && s.toUserId !== ctx.userId)) throw notFound("Settlement");
      await repos.friends.deleteSettlement(id);
    },
  };
}
