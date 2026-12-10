import "server-only";

import { and, asc, eq, isNull } from "drizzle-orm";
import type { HouseholdRepository, MemberRepository } from "@wepaid/core/application/ports/repositories";
import type { MembershipEnd } from "@wepaid/core/application/ports/household";
import { db, schema } from "@/infrastructure/db/client";

export const drizzleHouseholds: HouseholdRepository = {
  findById: (id) => db.query.households.findFirst({ where: eq(schema.households.id, id) }).then((r) => r ?? null),
  findByInviteCode: (code) => db.query.households.findFirst({ where: eq(schema.households.inviteCode, code) }).then((r) => r ?? null),
  async create(data) {
    const [row] = await db.insert(schema.households).values(data).returning();
    return row;
  },
  async update(id, patch) {
    const [row] = await db.update(schema.households).set(patch).where(eq(schema.households.id, id)).returning();
    return row;
  },
  itemExpenseRows: (householdId, itemId) =>
    db
      .select({
        id: schema.expenses.id,
        itemId: schema.expenses.itemId,
        paidByMemberId: schema.expenses.paidByMemberId,
        amountMinor: schema.expenses.amountMinor,
        date: schema.expenses.date,
        label: schema.expenses.label,
      })
      .from(schema.expenses)
      .where(and(eq(schema.expenses.householdId, householdId), eq(schema.expenses.itemId, itemId))),
  createWithOwner: (data, owner, startDate) =>
    // BEGIN IMMEDIATE (libSQL's default "write" mode): a second concurrent create waits, then sees the first membership.
    db.transaction(async (tx) => {
      const active = await tx.query.members.findFirst({
        where: and(eq(schema.members.userId, owner.userId), isNull(schema.members.leftAt)),
        columns: { id: true },
      });
      if (active) return null;
      const [household] = await tx.insert(schema.households).values(data).returning();
      const [member] = await tx
        .insert(schema.members)
        .values({ householdId: household.id, userId: owner.userId, role: "owner", displayName: owner.displayName, color: owner.color })
        .returning();
      await tx.insert(schema.memberPeriods).values({ memberId: member.id, startDate });
      return { household, member };
    }),
};

export const drizzleMembers: MemberRepository = {
  findActiveByUser: (userId) =>
    db.query.members
      .findFirst({ where: and(eq(schema.members.userId, userId), isNull(schema.members.leftAt)), with: { household: true } })
      .then((r) => r ?? null),
  findByHouseholdAndUser: (householdId, userId) =>
    db.query.members
      .findFirst({ where: and(eq(schema.members.householdId, householdId), eq(schema.members.userId, userId)) })
      .then((r) => r ?? null),
  findById: (id, householdId) =>
    db.query.members.findFirst({ where: and(eq(schema.members.id, id), eq(schema.members.householdId, householdId)) }).then((r) => r ?? null),
  listActive: (householdId) =>
    db.query.members.findMany({
      where: and(eq(schema.members.householdId, householdId), isNull(schema.members.leftAt)),
      orderBy: [asc(schema.members.joinedAt)],
    }),
  listAll: async (householdId) => {
    const rows = await db.query.members.findMany({
      where: eq(schema.members.householdId, householdId),
      orderBy: [asc(schema.members.joinedAt)],
      with: { user: { columns: { email: true } } },
    });
    return rows.map(({ user, ...m }) => ({ ...m, email: user.email }));
  },
  usedColors: async (householdId) =>
    (await db.select({ color: schema.members.color }).from(schema.members).where(eq(schema.members.householdId, householdId))).map((r) => r.color),
  async create(data) {
    const [row] = await db.insert(schema.members).values(data).returning();
    return row;
  },
  async update(id, patch) {
    const [row] = await db.update(schema.members).set(patch).where(eq(schema.members.id, id)).returning();
    return row;
  },
  async transferOwnership(fromMemberId, toMemberId) {
    await db.transaction(async (tx) => {
      await tx.update(schema.members).set({ role: "member" }).where(eq(schema.members.id, fromMemberId));
      await tx.update(schema.members).set({ role: "owner" }).where(eq(schema.members.id, toMemberId));
    });
  },

  transferOwnershipIfOwner: (fromMemberId, toMemberId) =>
    db
      .transaction(async (tx) => {
        // Conditional, so two racing transfers can't leave two owners: only a current, active owner can hand over,
        // and only to an active member of the same household.
        const demoted = await tx
          .update(schema.members)
          .set({ role: "member" })
          .where(and(eq(schema.members.id, fromMemberId), eq(schema.members.role, "owner"), isNull(schema.members.leftAt)))
          .returning({ householdId: schema.members.householdId });
        if (demoted.length !== 1) throw new TransferAborted();
        const promoted = await tx
          .update(schema.members)
          .set({ role: "owner" })
          .where(and(eq(schema.members.id, toMemberId), eq(schema.members.householdId, demoted[0].householdId), isNull(schema.members.leftAt)))
          .returning({ id: schema.members.id });
        if (promoted.length !== 1) throw new TransferAborted(); // rolls the demotion back
        return true;
      })
      .catch((err: unknown) => {
        if (err instanceof TransferAborted) return false;
        throw err;
      }),

  listByUser: (userId) =>
    db.query.members.findMany({
      where: eq(schema.members.userId, userId),
      orderBy: [asc(schema.members.joinedAt)],
      with: { household: true },
    }),

  listPeriods: async (householdId) =>
    db
      .select({
        id: schema.memberPeriods.id,
        memberId: schema.memberPeriods.memberId,
        startDate: schema.memberPeriods.startDate,
        endDate: schema.memberPeriods.endDate,
      })
      .from(schema.memberPeriods)
      .innerJoin(schema.members, eq(schema.members.id, schema.memberPeriods.memberId))
      .where(eq(schema.members.householdId, householdId))
      .orderBy(asc(schema.memberPeriods.startDate)),

  async setMemberSince(memberId, startDate) {
    await db.transaction(async (tx) => {
      const first = await tx.query.memberPeriods.findFirst({
        where: eq(schema.memberPeriods.memberId, memberId),
        orderBy: [asc(schema.memberPeriods.startDate)],
      });
      if (first) await tx.update(schema.memberPeriods).set({ startDate }).where(eq(schema.memberPeriods.id, first.id));
      else await tx.insert(schema.memberPeriods).values({ memberId, startDate });
    });
  },

  join: (data) =>
    db.transaction(async (tx) => {
      const active = await tx.query.members.findFirst({
        where: and(eq(schema.members.userId, data.userId), isNull(schema.members.leftAt)),
        columns: { id: true },
      });
      if (active) return null;
      // Nobody active owns the household (the owner left alone, or old data): whoever joins takes it over.
      const owner = await tx.query.members.findFirst({
        where: and(eq(schema.members.householdId, data.householdId), eq(schema.members.role, "owner"), isNull(schema.members.leftAt)),
        columns: { id: true },
      });
      const role = owner ? ("member" as const) : ("owner" as const);
      const previous = await tx.query.members.findFirst({
        where: and(eq(schema.members.householdId, data.householdId), eq(schema.members.userId, data.userId)),
      });
      // Rejoining reactivates the old row, keeping its first join date and its past periods.
      const [member] = previous
        ? await tx.update(schema.members).set({ leftAt: null, role }).where(eq(schema.members.id, previous.id)).returning()
        : await tx
            .insert(schema.members)
            .values({ householdId: data.householdId, userId: data.userId, role, displayName: data.displayName, color: data.color })
            .returning();
      // Close any period left open by old data before opening the new one.
      await tx
        .update(schema.memberPeriods)
        .set({ endDate: data.startDate })
        .where(and(eq(schema.memberPeriods.memberId, member.id), isNull(schema.memberPeriods.endDate)));
      await tx.insert(schema.memberPeriods).values({ memberId: member.id, startDate: data.startDate });
      return member;
    }),

  end: (memberId, end) =>
    endMembership(memberId, end).catch((error: unknown) => {
      if (error instanceof LeaveAborted) return { emptied: false, inviteCode: null, ownerless: true as const };
      throw error;
    }),
};

/** Thrown inside the leave transaction to roll it back; never escapes the repository. */
class LeaveAborted extends Error {}

const endMembership = (memberId: string, end: MembershipEnd) =>
    db.transaction(async (tx) => {
      const [member] = await tx
        .update(schema.members)
        .set({ leftAt: end.leftAt })
        .where(and(eq(schema.members.id, memberId), isNull(schema.members.leftAt)))
        .returning({ householdId: schema.members.householdId });
      if (!member) return { emptied: false, inviteCode: null };
      const open = await tx.query.memberPeriods.findMany({
        where: and(eq(schema.memberPeriods.memberId, memberId), isNull(schema.memberPeriods.endDate)),
      });
      for (const p of open) {
        // A period that started later than the end date (edited "member since") ends on its first day.
        await tx
          .update(schema.memberPeriods)
          .set({ endDate: p.startDate > end.endDate ? p.startDate : end.endDate })
          .where(eq(schema.memberPeriods.id, p.id));
      }
      const remaining = await tx.query.members.findMany({
        where: and(eq(schema.members.householdId, member.householdId), isNull(schema.members.leftAt)),
        columns: { id: true, role: true },
      });
      // Re-checked here, after the write and inside the transaction: the caller's "is an owner left?"
      // check ran before it, and a join or an ownership transfer may have landed in between.
      if (remaining.length > 0 && !remaining.some((m) => m.role === "owner")) throw new LeaveAborted();
      const emptied = remaining.length === 0;
      const rotate = end.rotateInviteCode;
      if (rotate && (rotate.when === "always" || emptied)) {
        await tx.update(schema.households).set({ inviteCode: rotate.code }).where(eq(schema.households.id, member.householdId));
        return { emptied, inviteCode: rotate.code };
      }
      return { emptied, inviteCode: null };
    });

/** Thrown inside the transfer transaction to roll it back; never escapes the repository. */
class TransferAborted extends Error {}
