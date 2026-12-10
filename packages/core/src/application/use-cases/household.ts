import type { MemberContext, UserContext } from "@wepaid/core/application/context";
import { badRequest, conflict, forbidden, notFound, parseOrThrow, tooManyAttempts } from "@wepaid/core/application/errors";
import type { Repositories } from "@wepaid/core/application/ports/repositories";
import { householdInput, inviteCodeInput, memberSinceInput, profileInput } from "@wepaid/core/application/validation";
import { CURRENCIES, MEMBER_COLORS } from "@wepaid/core/domain/constants";
import { DEFAULT_TIME_ZONE, todayISO } from "@wepaid/core/domain/dates";
import type { Household, Member, MemberPeriod } from "@wepaid/core/domain/entities";
import { generateInviteCode } from "@wepaid/core/domain/ids";
import { minorUnitsFor } from "@wepaid/core/domain/money";

/**
 * Wrong invite codes per person: 10 in 15 minutes. A code is the only gate to a household's money,
 * so guessing has to be slow; someone mistyping a code from chat is never stopped.
 */
export const JOIN_ATTEMPTS = { windowMs: 15 * 60 * 1000, max: 10 };

export function createHouseholdUseCases(repos: Repositories) {
  /** A free palette colour, or once all eight are taken, the least-used one (palette order breaks ties). */
  async function pickColor(householdId: string) {
    const uses = new Map<string, number>(MEMBER_COLORS.map((c) => [c, 0]));
    for (const c of await repos.members.usedColors(householdId)) {
      const key = c.toLowerCase();
      if (uses.has(key)) uses.set(key, uses.get(key)! + 1);
    }
    return MEMBER_COLORS.reduce((best, c) => (uses.get(c)! < uses.get(best)! ? c : best), MEMBER_COLORS[0]);
  }

  async function uniqueInviteCode() {
    for (let i = 0; i < 5; i++) {
      const code = generateInviteCode();
      if (!(await repos.households.findByInviteCode(code))) return code;
    }
    throw new Error("Could not generate a unique invite code");
  }

  /** Any money recorded in this household: an expense or an item's purchase price. */
  async function hasAmounts(householdId: string) {
    const [{ count }, items] = await Promise.all([
      repos.expenses.aggregate(householdId),
      repos.items.list(householdId, { includeArchived: true }),
    ]);
    return count > 0 || items.some((i) => i.purchasePriceMinor !== null);
  }

  /** The account name as a household display name: trimmed and capped, since auth endpoints may hand us anything. */
  function displayNameOf(user: UserContext) {
    return user.user.name.trim().slice(0, 60) || user.user.email.split("@")[0].slice(0, 60) || "Member";
  }

  function requireOwner(ctx: MemberContext, what: string) {
    if (ctx.member.role !== "owner") throw forbidden(`Only the owner can ${what}`);
  }

  /**
   * Server actions can be called with anything, not just what their TypeScript
   * signature says: a member id must be a short string before it reaches a query.
   */
  function memberIdOf(value: unknown): string {
    if (typeof value !== "string" || value.length === 0 || value.length > 64) throw badRequest("That is not a member id");
    return value;
  }

  async function activeOther(ctx: MemberContext, memberId: string) {
    const target = await repos.members.findById(memberIdOf(memberId), ctx.householdId);
    if (!target || target.leftAt || target.id === ctx.member.id) throw notFound("Member");
    return target;
  }

  /** The caller's active membership + household, or null (used by transports to build a MemberContext). */
  async function membershipOf(user: UserContext): Promise<MemberContext | null> {
    const row = await repos.members.findActiveByUser(user.userId);
    if (!row) return null;
    const { household, ...member } = row;
    return { ...user, member, household, householdId: household.id };
  }

  /**
   * A personal ledger opened before any household (the money page works without one) starts in the
   * default currency. While it holds no money, it follows the household you then create or join.
   */
  async function adoptHouseholdCurrency(userId: string, currency: string) {
    const profile = await repos.personal.ensureProfile(userId, currency);
    if (profile.currency === currency || profile.monthlyBudgetMinor !== null) return;
    const [{ count }, categories] = await Promise.all([
      repos.personal.aggregate(userId),
      repos.personal.listCategories(userId, { includeArchived: true }),
    ]);
    if (count > 0 || categories.some((c) => c.monthlyBudgetMinor !== null)) return;
    await repos.personal.updateProfile(userId, { currency });
  }

  return {
    membershipOf,

    /** Atomic: household + owner + their first membership period. */
    async create(user: UserContext, input: unknown): Promise<{ household: Household; member: Member }> {
      if (await repos.members.findActiveByUser(user.userId)) throw conflict("You are already in a household");
      const data = parseOrThrow(householdInput, input);
      const timeZone = data.timeZone ?? DEFAULT_TIME_ZONE;
      const created = await repos.households.createWithOwner(
        { name: data.name, currency: data.currency, timeZone, inviteCode: await uniqueInviteCode() },
        { userId: user.userId, displayName: displayNameOf(user), color: MEMBER_COLORS[0] },
        todayISO(new Date(), timeZone),
      );
      // Lost a race with a second create (a double click): the first one won.
      if (!created) throw conflict("You are already in a household");
      await adoptHouseholdCurrency(user.userId, created.household.currency);
      return created;
    },

    /**
     * Join with an invite code, atomically. Rejoining reactivates the old row —
     * its first join date and past periods stay — and opens a new period, so
     * the time away is never charged. If nobody active owns the household, the
     * joiner becomes its owner.
     */
    async join(user: UserContext, input: unknown): Promise<{ household: Household; member: Member }> {
      if (await repos.members.findActiveByUser(user.userId)) throw conflict("You are already in a household");
      const { code } = parseOrThrow(inviteCodeInput, input);
      // Checked before the lookup: past the limit, even a right guess is refused until the window ends.
      const key = `join-household:${user.userId}`;
      const tooMany = async () =>
        tooManyAttempts("Too many wrong invite codes. Wait a few minutes and try again.", await repos.limits.retryAfterSeconds(key, JOIN_ATTEMPTS));
      if (await repos.limits.blocked(key, JOIN_ATTEMPTS)) throw await tooMany();
      const household = await repos.households.findByInviteCode(code);
      if (!household) {
        if (!(await repos.limits.hit(key, JOIN_ATTEMPTS))) throw await tooMany();
        throw badRequest("No household has that invite code", { code: ["No household has that invite code"] });
      }
      const member = await repos.members.join({
        householdId: household.id,
        userId: user.userId,
        displayName: displayNameOf(user),
        color: await pickColor(household.id),
        startDate: todayISO(new Date(), household.timeZone),
      });
      if (!member) throw conflict("You are already in a household");
      await adoptHouseholdCurrency(user.userId, household.currency);
      return { household, member };
    },

    /**
     * Rename / change currency. Amounts are stored in minor units and are
     * relabelled, never converted — so a switch between currencies with a
     * different number of decimals (INR ↔ JPY) would multiply or divide every
     * amount by 100. That is refused once any money is recorded.
     */
    async update(ctx: MemberContext, input: unknown): Promise<Household> {
      requireOwner(ctx, "change household settings");
      const data = parseOrThrow(householdInput, input);
      const from = ctx.household.currency;
      if (data.currency !== from && minorUnitsFor(data.currency) !== minorUnitsFor(from) && (await hasAmounts(ctx.householdId))) {
        const decimals = (c: string) => (minorUnitsFor(c) === 0 ? "no decimals" : `${minorUnitsFor(c)} decimals`);
        const factor = 10 ** Math.abs(minorUnitsFor(from) - minorUnitsFor(data.currency));
        throw conflict(
          `The currency can't change from ${from} to ${data.currency} once amounts are recorded: ${from} has ${decimals(from)} and ${data.currency} has ${decimals(data.currency)}, so every amount would change ${factor}×. Amounts are relabelled, not converted.`,
        );
      }
      return repos.households.update(ctx.householdId, data);
    },

    /**
     * Currencies the household may switch to right now: any while nothing is
     * recorded, otherwise only those with the same number of decimals (a
     * relabel, e.g. INR → USD, which the UI asks the owner to confirm).
     */
    async allowedCurrencies(ctx: MemberContext): Promise<string[]> {
      const all = CURRENCIES.map((c) => c.code as string);
      if (!(await hasAmounts(ctx.householdId))) return all;
      const decimals = minorUnitsFor(ctx.household.currency);
      return all.filter((c) => minorUnitsFor(c) === decimals);
    },

    async regenerateInviteCode(ctx: MemberContext): Promise<string> {
      requireOwner(ctx, "regenerate the invite code");
      const code = await uniqueInviteCode();
      await repos.households.update(ctx.householdId, { inviteCode: code });
      return code;
    },

    /** Active members. */
    listMembers: (ctx: MemberContext) => repos.members.listActive(ctx.householdId),
    /** Everyone who was ever in the household, with emails (owner-facing screens only). */
    listMembersIncludingFormer: (ctx: MemberContext) => repos.members.listAll(ctx.householdId),

    /**
     * A colour must come from the palette (any hex let people pick white-on-white avatars and
     * the brand's own orange). Keeping a colour you already have still works, so an older
     * member whose colour predates the rule can save their name without changing it.
     */
    async updateProfile(ctx: MemberContext, input: unknown): Promise<Member> {
      const data = parseOrThrow(profileInput, input);
      const color = data.color.toLowerCase();
      const allowed = (MEMBER_COLORS as readonly string[]).includes(color) || color === ctx.member.color.toLowerCase();
      if (!allowed) throw badRequest("Pick one of the colours", { color: ["Pick one of the colours"] });
      return repos.members.update(ctx.member.id, { ...data, color: (MEMBER_COLORS as readonly string[]).includes(color) ? color : data.color });
    },

    /**
     * Soft-remove: their expenses and their share of the past stay attributed
     * to them, and their membership period closes today. The invite code
     * rotates in the same transaction, so they can't walk back in with it.
     */
    async removeMember(ctx: MemberContext, memberId: string): Promise<{ inviteCode: string }> {
      requireOwner(ctx, "remove members");
      memberIdOf(memberId);
      if (memberId === ctx.member.id) throw badRequest("You cannot remove yourself — transfer ownership first");
      await activeOther(ctx, memberId);
      const code = await uniqueInviteCode();
      const now = new Date();
      const ended = await repos.members.end(memberId, {
        leftAt: now,
        endDate: todayISO(now, ctx.household.timeZone),
        rotateInviteCode: { code, when: "always" },
      });
      if (ended.ownerless) throw conflict("They own the household now: they have to hand it over before they can be removed");
      return { inviteCode: code };
    },

    async transferOwnership(ctx: MemberContext, memberId: string): Promise<void> {
      requireOwner(ctx, "transfer ownership");
      await activeOther(ctx, memberId);
      // Conditional in one transaction: a racing second transfer finds you are no longer the owner.
      if (!(await repos.members.transferOwnershipIfOwner(ctx.member.id, memberId))) {
        throw conflict("Ownership has already changed — reload and try again");
      }
    },

    /**
     * Soft leave: closes your membership period today. An owner can only leave
     * once nobody else is left. When the last member leaves, the invite code
     * rotates (so an old code can't walk into an empty household) and the new
     * one is returned — it's the only way back in.
     */
    async leave(ctx: MemberContext): Promise<{ inviteCode: string | null }> {
      if (ctx.member.role === "owner") {
        const others = (await repos.members.listActive(ctx.householdId)).filter((m) => m.id !== ctx.member.id);
        if (others.length > 0) throw conflict("Transfer ownership to another member before leaving");
      }
      const now = new Date();
      const { inviteCode, ownerless } = await repos.members.end(ctx.member.id, {
        leftAt: now,
        endDate: todayISO(now, ctx.household.timeZone),
        rotateInviteCode: { code: await uniqueInviteCode(), when: "ifEmpty" },
      });
      // Someone joined, or ownership came to you, since the check above: nothing was written.
      if (ownerless) throw conflict("Transfer ownership to another member before leaving");
      return { inviteCode };
    },

    /** Members as anyone in the household may see them: no emails (those are the owner's, in Settings). */
    async listMembersPublic(ctx: MemberContext, { includeFormer = false }: { includeFormer?: boolean } = {}) {
      const rows = includeFormer ? await repos.members.listAll(ctx.householdId) : await repos.members.listActive(ctx.householdId);
      return rows.map((m) => ({ id: m.id, displayName: m.displayName, color: m.color, role: m.role, joinedAt: m.joinedAt, leftAt: m.leftAt, isMe: m.id === ctx.member.id }));
    },

    /** Membership periods of everyone who was ever in the household, oldest first. */
    periods: (ctx: MemberContext): Promise<MemberPeriod[]> => repos.members.listPeriods(ctx.householdId),

    /**
     * Owner: correct when a member started sharing the household's costs — the
     * start of their first period. Moving it back to the household's earliest
     * date makes them a founder, who also shares backfilled history.
     */
    async setMemberSince(ctx: MemberContext, memberId: string, input: unknown): Promise<void> {
      requireOwner(ctx, "change when members joined");
      const { memberSince } = parseOrThrow(memberSinceInput, input);
      // Nobody can have joined after today.
      const today = todayISO(new Date(), ctx.household.timeZone);
      if (memberSince > today) throw badRequest("Pick today or earlier", { memberSince: ["Pick today or earlier"] });
      const target = await repos.members.findById(memberIdOf(memberId), ctx.householdId);
      if (!target) throw notFound("Member");
      const own = (await repos.members.listPeriods(ctx.householdId)).filter((p) => p.memberId === memberId);
      // The first stay can't be stretched past its own end (or into the next stay).
      const limit = own[0]?.endDate ?? own[1]?.startDate ?? null;
      if (limit && memberSince > limit) {
        throw badRequest(`Pick ${limit} or earlier — their first stay ended then`, { memberSince: [`Pick ${limit} or earlier`] });
      }
      await repos.members.setMemberSince(memberId, memberSince);
    },
  };
}
