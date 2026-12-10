import "server-only";

import { and, desc, eq, gte, inArray, isNotNull, lte, ne, or, sql } from "drizzle-orm";
import type { ExpenseFilters, ExpenseRepository } from "@wepaid/core/application/ports/repositories";
import { ITEM_CATEGORY_META } from "@wepaid/core/domain/constants";
import { monthRange } from "@wepaid/core/domain/dates";
import type { DateRange } from "@wepaid/core/domain/stats";
import { foldKey } from "@wepaid/core/domain/text";
import { db, schema } from "@/infrastructure/db/client";
import { MIN_LABEL_USES, foldLabels } from "@/infrastructure/repositories/labels";
import { containsText } from "@/infrastructure/repositories/like";

/** One condition builder shared by list/aggregate so totals always match the list. */
/**
 * The stored spellings of a label, matched with the app's own case folding (SQLite's lower() only
 * folds ASCII, so "ÉPICERIE" and "épicerie" were two labels and a chip's filter missed half its rows).
 */
async function labelSpellings(householdId: string, label: string, excludeExpenseId?: string) {
  const key = foldKey(label);
  const rows = await db
    .select({ label: schema.expenses.label, n: sql<number>`count(*)` })
    .from(schema.expenses)
    .where(
      and(
        eq(schema.expenses.householdId, householdId),
        isNotNull(schema.expenses.label),
        excludeExpenseId ? ne(schema.expenses.id, excludeExpenseId) : undefined,
      ),
    )
    .groupBy(schema.expenses.label);
  return rows.filter((r) => foldKey(r.label!) === key).map((r) => ({ label: r.label!, n: Number(r.n) }));
}

async function conditions(householdId: string, f: ExpenseFilters) {
  const spellings = f.label ? (await labelSpellings(householdId, f.label)).map((r) => r.label) : [];
  return conditionsWith(householdId, f, spellings);
}

function conditionsWith(householdId: string, f: ExpenseFilters, spellings: string[]) {
  const conds = [eq(schema.expenses.householdId, householdId)];
  if (f.itemId) conds.push(eq(schema.expenses.itemId, f.itemId));
  if (f.memberId) conds.push(eq(schema.expenses.paidByMemberId, f.memberId));
  if (f.month) {
    const { from, to } = monthRange(f.month);
    conds.push(sql`${schema.expenses.date} between ${from} and ${to}`);
  }
  if (f.year) conds.push(sql`${schema.expenses.date} between ${`${f.year}-01-01`} and ${`${f.year}-12-31`}`);
  if (f.label) conds.push(spellings.length ? inArray(schema.expenses.label, spellings) : sql`0`);
  if (f.q) {
    // "Car" finds the Car's expenses, and a name finds what that person paid, not only labels and notes.
    const items = db.select({ id: schema.items.id }).from(schema.items).where(and(eq(schema.items.householdId, householdId), containsText(schema.items.name, f.q)));
    const payers = db
      .select({ id: schema.members.id })
      .from(schema.members)
      .where(and(eq(schema.members.householdId, householdId), containsText(schema.members.displayName, f.q)));
    conds.push(
      or(
        containsText(schema.expenses.label, f.q),
        containsText(schema.expenses.note, f.q),
        inArray(schema.expenses.itemId, items),
        inArray(schema.expenses.paidByMemberId, payers),
      )!,
    );
  }
  return and(...conds);
}

/** A date range as conditions (both ends inclusive, either may be open). */
const dateRange = (range?: DateRange) => [
  ...(range?.from ? [gte(schema.expenses.date, range.from)] : []),
  ...(range?.to ? [lte(schema.expenses.date, range.to)] : []),
];

/** Participant rows for an expense. An empty list stores nothing — "everyone". */
const participantRows = (expenseId: string, memberIds: string[]) => memberIds.map((memberId) => ({ expenseId, memberId }));

export const drizzleExpenses: ExpenseRepository = {
  async list(householdId, f = {}) {
    const rows = await db.query.expenses.findMany({
      where: await conditions(householdId, f),
      orderBy: [desc(schema.expenses.date), desc(schema.expenses.createdAt), desc(schema.expenses.id)], // id: a fixed order for ties, so pages never repeat or skip a row
      limit: f.limit ?? 200,
      offset: f.offset ?? 0,
      with: {
        item: { columns: { id: true, name: true, emoji: true } },
        paidBy: { columns: { id: true, displayName: true, color: true } },
        participants: { with: { member: { columns: { id: true, displayName: true, color: true } } } },
      },
    });
    return rows.map(({ participants, ...e }) => ({
      ...e,
      participants: participants.map((p) => ({ memberId: p.member.id, displayName: p.member.displayName, color: p.member.color })),
    }));
  },
  async aggregate(householdId, f = {}) {
    const [row] = await db
      .select({ total: sql<number>`coalesce(sum(${schema.expenses.amountMinor}), 0)`, count: sql<number>`count(*)` })
      .from(schema.expenses)
      .where(await conditions(householdId, f));
    return { total: Number(row.total), count: Number(row.count) };
  },
  async dayTotals(householdId, f, dates) {
    if (dates.length === 0) return {};
    const rows = await db
      .select({ date: schema.expenses.date, total: sql<number>`coalesce(sum(${schema.expenses.amountMinor}), 0)`, count: sql<number>`count(*)` })
      .from(schema.expenses)
      .where(and(await conditions(householdId, f), inArray(schema.expenses.date, [...new Set(dates)])))
      .groupBy(schema.expenses.date);
    return Object.fromEntries(rows.map((r) => [r.date, { total: Number(r.total), count: Number(r.count) }]));
  },
  async months(householdId) {
    const rows = await db
      .selectDistinct({ month: sql<string>`substr(${schema.expenses.date}, 1, 7)` })
      .from(schema.expenses)
      .where(eq(schema.expenses.householdId, householdId));
    return rows.map((r) => r.month).sort().reverse();
  },
  async findById(id, householdId) {
    const row = await db.query.expenses.findFirst({
      where: and(eq(schema.expenses.id, id), eq(schema.expenses.householdId, householdId)),
      with: { participants: { columns: { memberId: true } } },
    });
    if (!row) return null;
    const { participants, ...expense } = row;
    return { ...expense, participantMemberIds: participants.map((p) => p.memberId) };
  },
  async rows(householdId, range) {
    const where = and(eq(schema.expenses.householdId, householdId), ...dateRange(range));
    const rows = await db
      .select({
        id: schema.expenses.id,
        itemId: schema.expenses.itemId,
        paidByMemberId: schema.expenses.paidByMemberId,
        amountMinor: schema.expenses.amountMinor,
        date: schema.expenses.date,
        label: schema.expenses.label,
      })
      .from(schema.expenses)
      .where(where);

    // One extra query rather than a join: most expenses have no participant
    // rows at all, and the aggregation needs them grouped by expense anyway.
    const links = await db
      .select({ expenseId: schema.expenseParticipants.expenseId, memberId: schema.expenseParticipants.memberId })
      .from(schema.expenseParticipants)
      .innerJoin(schema.expenses, eq(schema.expenses.id, schema.expenseParticipants.expenseId))
      .where(where);

    const byExpense = new Map<string, string[]>();
    for (const l of links) byExpense.set(l.expenseId, [...(byExpense.get(l.expenseId) ?? []), l.memberId]);
    return rows.map((r) => ({ ...r, participantIds: byExpense.get(r.id) ?? null }));
  },
  async itemTotals(householdId, range) {
    const rows = await db
      .select({
        itemId: schema.expenses.itemId,
        total: sql<number>`coalesce(sum(${schema.expenses.amountMinor}), 0)`,
        count: sql<number>`count(*)`,
        lastDate: sql<string>`max(${schema.expenses.date})`,
      })
      .from(schema.expenses)
      .where(and(eq(schema.expenses.householdId, householdId), ...dateRange(range)))
      .groupBy(schema.expenses.itemId);
    return new Map(rows.map((r) => [r.itemId, { itemId: r.itemId, total: Number(r.total), count: Number(r.count), lastDate: r.lastDate }]));
  },
  // The expense row and its participant rows are written in one batch: libSQL
  // runs a batch as a single transaction, so a failure leaves neither behind and
  // two concurrent edits can't end up with one's amount and the other's people.
  async create(data, participantMemberIds) {
    const id = crypto.randomUUID();
    const insertRow = db.insert(schema.expenses).values({ ...data, id }).returning();
    if (!participantMemberIds.length) return (await insertRow)[0];
    const [[row]] = await db.batch([insertRow, db.insert(schema.expenseParticipants).values(participantRows(id, participantMemberIds))]);
    return row;
  },
  async update(id, patch, participantMemberIds) {
    const updateRow = db.update(schema.expenses).set(patch).where(eq(schema.expenses.id, id)).returning();
    if (!participantMemberIds) return (await updateRow)[0];
    const clear = db.delete(schema.expenseParticipants).where(eq(schema.expenseParticipants.expenseId, id));
    const [[row]] = participantMemberIds.length
      ? await db.batch([updateRow, clear, db.insert(schema.expenseParticipants).values(participantRows(id, participantMemberIds))])
      : await db.batch([updateRow, clear]);
    return row;
  },
  async delete(id, householdId) {
    const deleted = await db
      .delete(schema.expenses)
      .where(and(eq(schema.expenses.id, id), eq(schema.expenses.householdId, householdId)))
      .returning({ id: schema.expenses.id });
    return deleted.length > 0;
  },
  async labelSuggestionsByItem(householdId, items) {
    const used = await db
      .select({ itemId: schema.expenses.itemId, label: schema.expenses.label, n: sql<number>`count(*)` })
      .from(schema.expenses)
      .where(and(eq(schema.expenses.householdId, householdId), sql`${schema.expenses.label} is not null`))
      .groupBy(schema.expenses.itemId, schema.expenses.label);
    const rawByItem = new Map<string, { label: string; n: number }[]>();
    for (const u of used) {
      if (!u.label) continue;
      const list = rawByItem.get(u.itemId) ?? [];
      list.push({ label: u.label, n: Number(u.n) });
      rawByItem.set(u.itemId, list);
    }
    const out: Record<string, string[]> = {};
    for (const item of items) {
      const repeated = foldLabels(rawByItem.get(item.id) ?? [])
        .filter((l) => l.n >= MIN_LABEL_USES)
        .map((l) => l.label);
      const seen = new Set<string>();
      out[item.id] = [...repeated, ...ITEM_CATEGORY_META[item.category].labels].filter((l) => {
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
      .select({ label: schema.expenses.label, n: sql<number>`count(*)` })
      .from(schema.expenses)
      .where(and(eq(schema.expenses.householdId, householdId), sql`${schema.expenses.label} is not null`))
      .groupBy(schema.expenses.label);
    return foldLabels(rows.map((r) => ({ label: r.label!, n: Number(r.n) })))
      .map((l) => l.label)
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  },
  async matchLabel(householdId, label, excludeExpenseId) {
    // The most-used spelling (ties: the first alphabetically), as the suggestions show it.
    const [best] = (await labelSpellings(householdId, label, excludeExpenseId)).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
    return best?.label ?? null;
  },
};
