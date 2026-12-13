import "server-only";

import { and, desc, eq, inArray, notInArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type {
  BalanceSource,
  FriendRepository,
  GroupWithMembers,
  Participant,
  PendingRequest,
  SettlementWithRefs,
  SharedExpenseWithRefs,
} from "@wepaid/core/application/ports/repositories";
import { MEMBER_COLORS } from "@wepaid/core/domain/constants";
import { monthRange } from "@wepaid/core/domain/dates";
import type { Friend } from "@wepaid/core/domain/entities";
import { db, schema } from "@/infrastructure/db/client";

/**
 * Friends have no household membership to borrow a colour from, so their
 * identity colour is derived from their user id — stable everywhere they
 * appear, without another table.
 */
function colorFor(userId: string) {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  return MEMBER_COLORS[Math.abs(hash) % MEMBER_COLORS.length];
}

const pairWhere = (a: string, b: string) => {
  const [lo, hi] = a < b ? [a, b] : [b, a];
  return and(eq(schema.friendships.userAId, lo), eq(schema.friendships.userBId, hi));
};

const touches = (userId: string) => or(eq(schema.friendships.userAId, userId), eq(schema.friendships.userBId, userId));

/**
 * Every expense the user has a share in or paid for. The payer is always on
 * the expense (the use cases enforce it), so the second half is defence in
 * depth: a payer must never be blind to money owed to them.
 */
function visibleExpenses(userId: string) {
  return or(
    inArray(
      schema.sharedExpenses.id,
      db.select({ id: schema.sharedExpenseShares.expenseId }).from(schema.sharedExpenseShares).where(eq(schema.sharedExpenseShares.userId, userId)),
    ),
    eq(schema.sharedExpenses.paidByUserId, userId),
  )!;
}

export const drizzleFriends: FriendRepository = {
  async findUserByEmail(email) {
    const row = await db.query.user.findFirst({ where: eq(sql`lower(${schema.user.email})`, email.toLowerCase()) });
    return row ? { userId: row.id, name: row.name, email: row.email } : null;
  },

  async findUsers(userIds) {
    if (userIds.length === 0) return [];
    const rows = await db
      .select({ id: schema.user.id, name: schema.user.name, email: schema.user.email })
      .from(schema.user)
      .where(inArray(schema.user.id, userIds));
    return rows.map((r) => ({ userId: r.id, name: r.name, email: null, color: colorFor(r.id), viaHousehold: false }));
  },

  async hasSharedHistory(a, b) {
    const mine = alias(schema.sharedExpenseShares, "mine");
    const theirs = alias(schema.sharedExpenseShares, "theirs");
    const [together] = await db
      .select({ id: mine.expenseId })
      .from(mine)
      .innerJoin(theirs, eq(theirs.expenseId, mine.expenseId))
      .where(and(eq(mine.userId, a), eq(theirs.userId, b)))
      .limit(1);
    if (together) return true;
    const [settled] = await db
      .select({ id: schema.settlements.id })
      .from(schema.settlements)
      .where(
        or(
          and(eq(schema.settlements.fromUserId, a), eq(schema.settlements.toUserId, b)),
          and(eq(schema.settlements.fromUserId, b), eq(schema.settlements.toUserId, a)),
        ),
      )
      .limit(1);
    return !!settled;
  },

  findFriendship: (a, b) => db.query.friendships.findFirst({ where: pairWhere(a, b) }).then((r) => r ?? null),
  findFriendshipById: (id) => db.query.friendships.findFirst({ where: eq(schema.friendships.id, id) }).then((r) => r ?? null),

  async createFriendship(data) {
    // The pair is unique; a request crossing another one in flight lands here as a no-op.
    const [row] = await db.insert(schema.friendships).values(data).onConflictDoNothing().returning();
    return row ?? null;
  },

  async acceptFriendship(id) {
    const [row] = await db
      .update(schema.friendships)
      .set({ status: "accepted", respondedAt: new Date() })
      .where(eq(schema.friendships.id, id))
      .returning();
    return row;
  },

  async deleteFriendship(id) {
    await db.delete(schema.friendships).where(eq(schema.friendships.id, id));
  },

  async listFriends(userId) {
    const rows = await db
      .select({
        friendshipId: schema.friendships.id,
        since: schema.friendships.createdAt,
        otherId: sql<string>`case when ${schema.friendships.userAId} = ${userId} then ${schema.friendships.userBId} else ${schema.friendships.userAId} end`,
        name: schema.user.name,
        email: schema.user.email,
      })
      .from(schema.friendships)
      .innerJoin(
        schema.user,
        eq(
          schema.user.id,
          sql`case when ${schema.friendships.userAId} = ${userId} then ${schema.friendships.userBId} else ${schema.friendships.userAId} end`,
        ),
      )
      .where(and(touches(userId), eq(schema.friendships.status, "accepted")));

    return rows.map<Friend>((r) => ({
      userId: r.otherId,
      name: r.name,
      email: r.email,
      color: colorFor(r.otherId),
      friendshipId: r.friendshipId,
      since: r.since,
    }));
  },

  listIncomingRequests: (userId) => pendingRequests(userId, "incoming"),
  listOutgoingRequests: (userId) => pendingRequests(userId, "outgoing"),

  /**
   * Who you may put on an expense: accepted friends, plus anyone active in your
   * household. Household co-members appear without a friend request — splitting
   * a dinner with your own household shouldn't need one.
   */
  async listParticipants(userId) {
    const friends = await drizzleFriends.listFriends(userId);
    const byId = new Map<string, Participant>(
      friends.map((f) => [f.userId, { userId: f.userId, name: f.name, email: f.email, color: f.color, viaHousehold: false }]),
    );

    const membership = await db.query.members.findFirst({
      where: and(eq(schema.members.userId, userId), sql`${schema.members.leftAt} is null`),
    });
    if (membership) {
      const housemates = await db
        .select({ userId: schema.members.userId, displayName: schema.members.displayName, color: schema.members.color })
        .from(schema.members)
        .where(
          and(
            eq(schema.members.householdId, membership.householdId),
            sql`${schema.members.leftAt} is null`,
            sql`${schema.members.userId} <> ${userId}`,
          ),
        );
      // A housemate who is also a friend keeps the household display name and colour — and, being a friend, their email.
      for (const h of housemates) {
        byId.set(h.userId, { userId: h.userId, name: h.displayName, email: byId.get(h.userId)?.email ?? null, color: h.color, viaHousehold: true });
      }
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  },

  async listGroups(userId) {
    const mine = await db
      .select({ groupId: schema.friendGroupMembers.groupId })
      .from(schema.friendGroupMembers)
      .where(eq(schema.friendGroupMembers.userId, userId));
    if (mine.length === 0) return [];
    return groupsByIds(mine.map((g) => g.groupId));
  },

  async findGroup(id) {
    const [group] = await groupsByIds([id]);
    return group ?? null;
  },

  createGroup: (data, memberIds) =>
    db.transaction(async (tx) => {
      const [group] = await tx.insert(schema.friendGroups).values(data).returning();
      if (memberIds.length) {
        await tx.insert(schema.friendGroupMembers).values(memberIds.map((userId) => ({ groupId: group.id, userId })));
      }
      return group;
    }),

  updateGroup: (id, patch, memberIds, guard) =>
    db.transaction(async (tx) => {
      if (guard) guard(await balanceRows(eq(schema.sharedExpenses.groupId, id), eq(schema.settlements.groupId, id), tx));
      const [row] = await tx.update(schema.friendGroups).set(patch).where(eq(schema.friendGroups.id, id)).returning();
      if (memberIds) {
        // Only the difference moves: people staying keep their row.
        await tx
          .delete(schema.friendGroupMembers)
          .where(and(eq(schema.friendGroupMembers.groupId, id), notInArray(schema.friendGroupMembers.userId, memberIds)));
        if (memberIds.length) {
          await tx
            .insert(schema.friendGroupMembers)
            .values(memberIds.map((userId) => ({ groupId: id, userId })))
            .onConflictDoNothing();
        }
      }
      return row;
    }),

  async deleteGroup(id) {
    const gone = await db
      .delete(schema.friendGroups)
      .where(
        and(
          eq(schema.friendGroups.id, id),
          sql`not exists (select 1 from ${schema.sharedExpenses} where ${schema.sharedExpenses.groupId} = ${id})`,
          sql`not exists (select 1 from ${schema.settlements} where ${schema.settlements.groupId} = ${id})`,
        ),
      )
      .returning({ id: schema.friendGroups.id });
    return gone.length > 0;
  },

  async listExpenses(userId, f = {}) {
    const conds = [visibleExpenses(userId)];
    if (f.groupId) conds.push(eq(schema.sharedExpenses.groupId, f.groupId));
    if (f.withUserId) {
      conds.push(
        inArray(
          schema.sharedExpenses.id,
          db
            .select({ id: schema.sharedExpenseShares.expenseId })
            .from(schema.sharedExpenseShares)
            .where(eq(schema.sharedExpenseShares.userId, f.withUserId)),
        ),
      );
    }
    if (f.month) {
      const { from, to } = monthRange(f.month);
      conds.push(sql`${schema.sharedExpenses.date} between ${from} and ${to}`);
    }
    if (f.q) {
      // `%` and `_` typed into search are literal characters, not wildcards.
      const needle = `%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      conds.push(sql`(${schema.sharedExpenses.label} like ${needle} escape '\\' or ${schema.sharedExpenses.note} like ${needle} escape '\\')`);
    }

    const rows = await db.query.sharedExpenses.findMany({
      where: and(...conds),
      orderBy: [desc(schema.sharedExpenses.date), desc(schema.sharedExpenses.createdAt), desc(schema.sharedExpenses.id)],
      limit: f.limit ?? 200,
      offset: f.offset ?? 0,
      with: {
        paidBy: { columns: { id: true, name: true } },
        group: { columns: { id: true, name: true, emoji: true } },
        shares: { with: { user: { columns: { id: true, name: true } } } },
      },
    });
    return rows.map(shapeExpense);
  },

  async findExpense(id) {
    const row = await db.query.sharedExpenses.findFirst({
      where: eq(schema.sharedExpenses.id, id),
      with: {
        paidBy: { columns: { id: true, name: true } },
        group: { columns: { id: true, name: true, emoji: true } },
        shares: { with: { user: { columns: { id: true, name: true } } } },
      },
    });
    return row ? shapeExpense(row) : null;
  },

  /** The expense and its shares land together or not at all — shares must always add up to the total. */
  createExpense: (data, shares, guard) =>
    db.transaction(async (tx) => {
      if (guard && data.groupId) guard(await groupMemberIds(data.groupId, tx));
      const [row] = await tx.insert(schema.sharedExpenses).values(data).returning();
      await tx.insert(schema.sharedExpenseShares).values(shares.map((s) => ({ ...s, expenseId: row.id })));
      return row;
    }),

  updateExpense: (id, patch, shares, guard) =>
    db.transaction(async (tx) => {
      if (guard && patch.groupId) guard(await groupMemberIds(patch.groupId, tx));
      const [row] = await tx.update(schema.sharedExpenses).set(patch).where(eq(schema.sharedExpenses.id, id)).returning();
      // Shares are replaced wholesale — participants can be added or dropped.
      await tx.delete(schema.sharedExpenseShares).where(eq(schema.sharedExpenseShares.expenseId, id));
      await tx.insert(schema.sharedExpenseShares).values(shares.map((s) => ({ ...s, expenseId: id })));
      return row;
    }),

  async deleteExpense(id) {
    const gone = await db.delete(schema.sharedExpenses).where(eq(schema.sharedExpenses.id, id)).returning({ id: schema.sharedExpenses.id });
    return gone.length > 0;
  },

  async listSettlements(userId, f = {}) {
    const conds = [or(eq(schema.settlements.fromUserId, userId), eq(schema.settlements.toUserId, userId))!];
    if (f.groupId) conds.push(eq(schema.settlements.groupId, f.groupId));
    if (f.withUserId) {
      conds.push(or(eq(schema.settlements.fromUserId, f.withUserId), eq(schema.settlements.toUserId, f.withUserId))!);
    }
    const rows = await db
      .select({
        settlement: schema.settlements,
        fromName: sql<string>`(select name from ${schema.user} where id = ${schema.settlements.fromUserId})`,
        toName: sql<string>`(select name from ${schema.user} where id = ${schema.settlements.toUserId})`,
      })
      .from(schema.settlements)
      .where(and(...conds))
      .orderBy(desc(schema.settlements.date), desc(schema.settlements.createdAt), desc(schema.settlements.id))
      .limit(f.limit ?? 100)
      .offset(f.offset ?? 0);

    return rows.map<SettlementWithRefs>((r) => ({
      ...r.settlement,
      from: { userId: r.settlement.fromUserId, name: r.fromName },
      to: { userId: r.settlement.toUserId, name: r.toName },
    }));
  },

  findSettlement: (id) => db.query.settlements.findFirst({ where: eq(schema.settlements.id, id) }).then((r) => r ?? null),

  async createSettlement(data) {
    const [row] = await db.insert(schema.settlements).values(data).returning();
    return row;
  },

  async deleteSettlement(id) {
    const gone = await db.delete(schema.settlements).where(eq(schema.settlements.id, id)).returning({ id: schema.settlements.id });
    return gone.length > 0;
  },

  balanceSource: (userId) =>
    balanceRows(
      visibleExpenses(userId),
      or(eq(schema.settlements.fromUserId, userId), eq(schema.settlements.toUserId, userId))!,
    ),

  groupBalanceSource: (groupId) => balanceRows(eq(schema.sharedExpenses.groupId, groupId), eq(schema.settlements.groupId, groupId)),
};

// --- helpers ---------------------------------------------------------------------

/** The minimal rows balance maths needs, for whichever expenses and settlements match. */
/** `db`, or the transaction a read has to see (and be serialised with). */
type Reader = Pick<typeof db, "query" | "select">;

async function groupMemberIds(groupId: string, reader: Reader): Promise<string[]> {
  const rows = await reader
    .select({ userId: schema.friendGroupMembers.userId })
    .from(schema.friendGroupMembers)
    .where(eq(schema.friendGroupMembers.groupId, groupId));
  return rows.map((r) => r.userId);
}

async function balanceRows(expensesWhere: SQL, settlementsWhere: SQL, reader: Reader = db): Promise<BalanceSource> {
  const expenses = await reader.query.sharedExpenses.findMany({
    where: expensesWhere,
    columns: { paidByUserId: true, groupId: true, currency: true },
    with: { shares: { columns: { userId: true, shareMinor: true } } },
  });
  const settlements = await reader
    .select({
      fromUserId: schema.settlements.fromUserId,
      toUserId: schema.settlements.toUserId,
      groupId: schema.settlements.groupId,
      amountMinor: schema.settlements.amountMinor,
      currency: schema.settlements.currency,
    })
    .from(schema.settlements)
    .where(settlementsWhere);
  return { expenses, settlements };
}

type ExpenseRow = typeof schema.sharedExpenses.$inferSelect & {
  paidBy: { id: string; name: string };
  group: { id: string; name: string; emoji: string } | null;
  shares: { userId: string; shareMinor: number; expenseId: string; user: { id: string; name: string } }[];
};

function shapeExpense(row: ExpenseRow): SharedExpenseWithRefs {
  return {
    ...row,
    paidBy: { userId: row.paidBy.id, name: row.paidBy.name },
    group: row.group,
    shares: row.shares.map((s) => ({ expenseId: s.expenseId, userId: s.userId, shareMinor: s.shareMinor, name: s.user.name, color: colorFor(s.userId) })),
  };
}

async function pendingRequests(userId: string, direction: "incoming" | "outgoing"): Promise<PendingRequest[]> {
  const otherId = sql<string>`case when ${schema.friendships.userAId} = ${userId} then ${schema.friendships.userBId} else ${schema.friendships.userAId} end`;
  const rows = await db
    .select({
      friendshipId: schema.friendships.id,
      createdAt: schema.friendships.createdAt,
      otherId,
      name: schema.user.name,
      email: schema.user.email,
    })
    .from(schema.friendships)
    .innerJoin(schema.user, eq(schema.user.id, otherId))
    .where(
      and(
        touches(userId),
        eq(schema.friendships.status, "pending"),
        direction === "incoming"
          ? sql`${schema.friendships.requestedByUserId} <> ${userId}`
          : eq(schema.friendships.requestedByUserId, userId),
      ),
    );

  return rows.map((r) => ({
    friendshipId: r.friendshipId,
    // A request you sent shows the email you typed, not their account name: until they accept, a
    // request must not tell you who is behind an address. Requests you received keep the sender's name.
    user: { userId: r.otherId, name: direction === "outgoing" ? r.email : r.name, email: r.email, color: colorFor(r.otherId) },
    createdAt: r.createdAt,
  }));
}

async function groupsByIds(ids: string[]): Promise<GroupWithMembers[]> {
  const groups = await db.query.friendGroups.findMany({
    where: inArray(schema.friendGroups.id, ids),
    with: { members: { with: { user: { columns: { id: true, name: true } } } } },
  });
  return groups
    .map((g) => ({
      ...g,
      members: g.members
        .map((m) => ({
          userId: m.user.id,
          name: m.user.name,
          email: null,
          color: colorFor(m.user.id),
          viaHousehold: false,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
