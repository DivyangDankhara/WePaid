import "server-only";

import { and, asc, desc, eq, like, sql } from "drizzle-orm";
import type { ExpenseFilters, ExpenseRepository } from "@/application/ports/repositories";
import { ITEM_CATEGORY_META } from "@/domain/constants";
import { monthRange } from "@/domain/dates";
import { db, schema } from "@/infrastructure/db/client";

/** One condition builder shared by list/aggregate so totals always match the list. */
function conditions(householdId: string, f: ExpenseFilters) {
  const conds = [eq(schema.expenses.householdId, householdId)];
  if (f.itemId) conds.push(eq(schema.expenses.itemId, f.itemId));
  if (f.memberId) conds.push(eq(schema.expenses.paidByMemberId, f.memberId));
  if (f.month) {
    const { from, to } = monthRange(f.month);
    conds.push(sql`${schema.expenses.date} between ${from} and ${to}`);
  }
  if (f.label) conds.push(eq(schema.expenses.label, f.label));
  if (f.q) {
    const needle = `%${f.q}%`;
    conds.push(sql`(${like(schema.expenses.label, needle)} or ${like(schema.expenses.note, needle)})`);
  }
  return and(...conds);
}

export const drizzleExpenses: ExpenseRepository = {
  list(householdId, f = {}) {
    return db.query.expenses.findMany({
      where: conditions(householdId, f),
      orderBy: [desc(schema.expenses.date), desc(schema.expenses.createdAt)],
      limit: f.limit ?? 200,
      offset: f.offset ?? 0,
      with: {
        item: { columns: { id: true, name: true, emoji: true } },
        paidBy: { columns: { id: true, displayName: true, color: true } },
      },
    });
  },
  async aggregate(householdId, f = {}) {
    const [row] = await db
      .select({ total: sql<number>`coalesce(sum(${schema.expenses.amountMinor}), 0)`, count: sql<number>`count(*)` })
      .from(schema.expenses)
      .where(conditions(householdId, f));
    return { total: Number(row.total), count: Number(row.count) };
  },
  async months(householdId) {
    const rows = await db
      .selectDistinct({ month: sql<string>`substr(${schema.expenses.date}, 1, 7)` })
      .from(schema.expenses)
      .where(eq(schema.expenses.householdId, householdId));
    return rows.map((r) => r.month).sort().reverse();
  },
  findById: (id, householdId) =>
    db.query.expenses
      .findFirst({ where: and(eq(schema.expenses.id, id), eq(schema.expenses.householdId, householdId)) })
      .then((r) => r ?? null),
  rows: (householdId) =>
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
      .where(eq(schema.expenses.householdId, householdId)),
  async create(data) {
    const [row] = await db.insert(schema.expenses).values(data).returning();
    return row;
  },
  async update(id, patch) {
    const [row] = await db.update(schema.expenses).set(patch).where(eq(schema.expenses.id, id)).returning();
    return row;
  },
  async delete(id, householdId) {
    const deleted = await db
      .delete(schema.expenses)
      .where(and(eq(schema.expenses.id, id), eq(schema.expenses.householdId, householdId)))
      .returning({ id: schema.expenses.id });
    return deleted.length > 0;
  },
  /** Per item: labels used before (most-used first), then the category starters. One grouped query. */
  async labelSuggestionsByItem(householdId, items) {
    const used = await db
      .select({ itemId: schema.expenses.itemId, label: schema.expenses.label, n: sql<number>`count(*)` })
      .from(schema.expenses)
      .where(and(eq(schema.expenses.householdId, householdId), sql`${schema.expenses.label} is not null`))
      .groupBy(schema.expenses.itemId, schema.expenses.label)
      .orderBy(desc(sql`count(*)`));
    const byItem = new Map<string, string[]>();
    for (const u of used) {
      if (!u.label) continue;
      (byItem.get(u.itemId) ?? byItem.set(u.itemId, []).get(u.itemId)!).push(u.label);
    }
    const out: Record<string, string[]> = {};
    for (const item of items) {
      const seen = new Set<string>();
      out[item.id] = [...(byItem.get(item.id) ?? []), ...ITEM_CATEGORY_META[item.category].labels].filter((l) => {
        const k = l.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    }
    return out;
  },
  async distinctLabels(householdId) {
    const rows = await db
      .selectDistinct({ label: schema.expenses.label })
      .from(schema.expenses)
      .where(and(eq(schema.expenses.householdId, householdId), sql`${schema.expenses.label} is not null`))
      .orderBy(asc(schema.expenses.label));
    return rows.map((r) => r.label!);
  },
};
