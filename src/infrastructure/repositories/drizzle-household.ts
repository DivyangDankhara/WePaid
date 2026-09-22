import "server-only";

import { and, asc, eq, isNull } from "drizzle-orm";
import type { HouseholdRepository, MemberRepository } from "@/application/ports/repositories";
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
};
