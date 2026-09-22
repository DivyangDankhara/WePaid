import "server-only";

import { and, asc, desc, eq, isNull, like, max, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { ITEM_CATEGORY_META } from "./constants";
import { monthRange } from "./dates";
import type { ExpenseRow } from "./stats";

export async function getActiveMembers(householdId: string) {
  return db.query.members.findMany({
    where: and(eq(schema.members.householdId, householdId), isNull(schema.members.leftAt)),
    orderBy: [asc(schema.members.joinedAt)],
  });
}

/** Everyone who was ever in the household — needed to name payers of old expenses. */
export async function getAllMembers(householdId: string) {
  return db.query.members.findMany({
    where: eq(schema.members.householdId, householdId),
    orderBy: [asc(schema.members.joinedAt)],
    with: { user: { columns: { email: true } } },
  });
}

export async function getItems(householdId: string, opts: { includeArchived?: boolean } = {}) {
  return db.query.items.findMany({
    where: opts.includeArchived
      ? eq(schema.items.householdId, householdId)
      : and(eq(schema.items.householdId, householdId), eq(schema.items.isArchived, false)),
    orderBy: [asc(schema.items.isArchived), asc(schema.items.name)],
  });
}

export async function getItem(id: string, householdId: string) {
  return db.query.items.findFirst({
    where: and(eq(schema.items.id, id), eq(schema.items.householdId, householdId)),
  });
}

/** Slim rows for the pure stats functions — the whole household fits in memory fine. */
export async function getExpenseRows(householdId: string): Promise<ExpenseRow[]> {
  return db
    .select({
      id: schema.expenses.id,
      itemId: schema.expenses.itemId,
      paidByMemberId: schema.expenses.paidByMemberId,
      amountMinor: schema.expenses.amountMinor,
      date: schema.expenses.date,
      label: schema.expenses.label,
    })
    .from(schema.expenses)
    .where(eq(schema.expenses.householdId, householdId));
}

export type ExpenseFilters = {
  itemId?: string;
  memberId?: string;
  /** YYYY-MM */
  month?: string;
  label?: string;
  q?: string;
  limit?: number;
  offset?: number;
};

export async function getExpenses(householdId: string, f: ExpenseFilters = {}) {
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
  return db.query.expenses.findMany({
    where: and(...conds),
    orderBy: [desc(schema.expenses.date), desc(schema.expenses.createdAt)],
    limit: f.limit ?? 200,
    offset: f.offset ?? 0,
    with: {
      item: { columns: { id: true, name: true, emoji: true } },
      paidBy: { columns: { id: true, displayName: true, color: true } },
    },
  });
}
export type ExpenseWithRefs = Awaited<ReturnType<typeof getExpenses>>[number];

export async function getExpense(id: string, householdId: string) {
  return db.query.expenses.findFirst({
    where: and(eq(schema.expenses.id, id), eq(schema.expenses.householdId, householdId)),
  });
}

/**
 * Per item: labels used before (most-used first), then the category starters.
 * One grouped query for the whole household — the add form needs every item's list.
 */
export async function getLabelSuggestionsByItem(
  householdId: string,
  items: { id: string; category: keyof typeof ITEM_CATEGORY_META }[],
): Promise<Record<string, string[]>> {
  const used = await db
    .select({ itemId: schema.expenses.itemId, label: schema.expenses.label, n: sql<number>`count(*)` })
    .from(schema.expenses)
    .where(and(eq(schema.expenses.householdId, householdId), sql`${schema.expenses.label} is not null`))
    .groupBy(schema.expenses.itemId, schema.expenses.label)
    .orderBy(desc(sql`count(*)`));

  const byItem = new Map<string, string[]>();
  for (const u of used) {
    if (!u.label) continue;
    const list = byItem.get(u.itemId) ?? [];
    list.push(u.label);
    byItem.set(u.itemId, list);
  }

  const out: Record<string, string[]> = {};
  for (const item of items) {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const l of [...(byItem.get(item.id) ?? []), ...ITEM_CATEGORY_META[item.category].labels]) {
      const key = l.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(l);
      }
    }
    out[item.id] = list;
  }
  return out;
}

/** All distinct labels in the household (for the expenses filter). */
export async function getHouseholdLabels(householdId: string) {
  const rows = await db
    .selectDistinct({ label: schema.expenses.label })
    .from(schema.expenses)
    .where(and(eq(schema.expenses.householdId, householdId), sql`${schema.expenses.label} is not null`))
    .orderBy(asc(schema.expenses.label));
  return rows.map((r) => r.label!);
}

/** Item ids ordered by most recent expense — so the add form shows the likely pick first. */
export async function getItemRecency(householdId: string) {
  const rows = await db
    .select({ itemId: schema.expenses.itemId, last: max(schema.expenses.createdAt) })
    .from(schema.expenses)
    .where(eq(schema.expenses.householdId, householdId))
    .groupBy(schema.expenses.itemId);
  return new Map(rows.map((r) => [r.itemId, r.last ? Number(r.last) : 0]));
}
