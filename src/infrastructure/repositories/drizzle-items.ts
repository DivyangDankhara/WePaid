import "server-only";

import { and, asc, count, eq, max } from "drizzle-orm";
import type { ItemRepository } from "@wepaid/core/application/ports/repositories";
import { db, schema } from "@/infrastructure/db/client";

export const drizzleItems: ItemRepository = {
  list: (householdId, opts = {}) =>
    db.query.items.findMany({
      where: opts.includeArchived
        ? eq(schema.items.householdId, householdId)
        : and(eq(schema.items.householdId, householdId), eq(schema.items.isArchived, false)),
      orderBy: [asc(schema.items.isArchived), asc(schema.items.name)],
    }),
  findById: (id, householdId) =>
    db.query.items.findFirst({ where: and(eq(schema.items.id, id), eq(schema.items.householdId, householdId)) }).then((r) => r ?? null),
  async create(data) {
    const [row] = await db.insert(schema.items).values(data).returning();
    return row;
  },
  async update(id, patch) {
    const [row] = await db.update(schema.items).set(patch).where(eq(schema.items.id, id)).returning();
    return row;
  },
  async delete(id, householdId) {
    await db.delete(schema.items).where(and(eq(schema.items.id, id), eq(schema.items.householdId, householdId)));
  },
  async countExpenses(itemId, householdId) {
    const [{ n }] = await db
      .select({ n: count() })
      .from(schema.expenses)
      .where(and(eq(schema.expenses.itemId, itemId), eq(schema.expenses.householdId, householdId)));
    return n;
  },
  async recency(householdId) {
    const rows = await db
      .select({ itemId: schema.expenses.itemId, last: max(schema.expenses.createdAt) })
      .from(schema.expenses)
      .where(eq(schema.expenses.householdId, householdId))
      .groupBy(schema.expenses.itemId);
    return new Map(rows.map((r) => [r.itemId, r.last ? Number(r.last) : 0]));
  },
};
