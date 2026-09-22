import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { DEFAULT_PERSONAL_CATEGORIES } from "./constants";
import { requireMember } from "./session";
import { monthRange } from "./dates";
import type { ExpenseRow } from "./stats";

/**
 * The user's personal ledger, created on first visit with starter categories.
 * Currency defaults to the household's so both ledgers read the same.
 */
export async function ensurePersonalProfile(userId: string, defaultCurrency: string) {
  const existing = await db.query.personalProfiles.findFirst({ where: eq(schema.personalProfiles.userId, userId) });
  if (existing) return existing;
  const [profile] = await db.insert(schema.personalProfiles).values({ userId, currency: defaultCurrency }).returning();
  await db
    .insert(schema.personalCategories)
    .values(DEFAULT_PERSONAL_CATEGORIES.map((c, i) => ({ userId, name: c.name, emoji: c.emoji, sortOrder: i })));
  return profile;
}

/** Membership + the personal ledger (created on first use). */
export async function requirePersonal() {
  const m = await requireMember();
  const profile = await ensurePersonalProfile(m.session.user.id, m.household.currency);
  return { ...m, userId: m.session.user.id, profile };
}

export async function getPersonalCategories(userId: string, opts: { includeArchived?: boolean } = {}) {
  return db.query.personalCategories.findMany({
    where: opts.includeArchived
      ? eq(schema.personalCategories.userId, userId)
      : and(eq(schema.personalCategories.userId, userId), eq(schema.personalCategories.isArchived, false)),
    orderBy: [asc(schema.personalCategories.isArchived), asc(schema.personalCategories.sortOrder), asc(schema.personalCategories.name)],
  });
}

export async function getPersonalCategory(id: string, userId: string) {
  return db.query.personalCategories.findFirst({
    where: and(eq(schema.personalCategories.id, id), eq(schema.personalCategories.userId, userId)),
  });
}

/**
 * Slim rows shaped like household ExpenseRow so the same pure stats functions
 * apply: `itemId` carries the category, `paidByMemberId` the user.
 */
export async function getPersonalExpenseRows(userId: string): Promise<(ExpenseRow & { categoryId: string })[]> {
  const rows = await db
    .select({
      id: schema.personalExpenses.id,
      categoryId: schema.personalExpenses.categoryId,
      amountMinor: schema.personalExpenses.amountMinor,
      date: schema.personalExpenses.date,
      label: schema.personalExpenses.label,
    })
    .from(schema.personalExpenses)
    .where(eq(schema.personalExpenses.userId, userId));
  return rows.map((r) => ({ ...r, itemId: r.categoryId, paidByMemberId: userId }));
}

export type PersonalExpenseFilters = {
  categoryId?: string;
  /** YYYY-MM */
  month?: string;
  q?: string;
  limit?: number;
  offset?: number;
};

export async function getPersonalExpenses(userId: string, f: PersonalExpenseFilters = {}) {
  const conds = [eq(schema.personalExpenses.userId, userId)];
  if (f.categoryId) conds.push(eq(schema.personalExpenses.categoryId, f.categoryId));
  if (f.month) {
    const { from, to } = monthRange(f.month);
    conds.push(sql`${schema.personalExpenses.date} between ${from} and ${to}`);
  }
  if (f.q) {
    const needle = `%${f.q}%`;
    conds.push(sql`(${schema.personalExpenses.label} like ${needle} or ${schema.personalExpenses.note} like ${needle})`);
  }
  return db.query.personalExpenses.findMany({
    where: and(...conds),
    orderBy: [desc(schema.personalExpenses.date), desc(schema.personalExpenses.createdAt)],
    limit: f.limit ?? 200,
    offset: f.offset ?? 0,
    with: { category: { columns: { id: true, name: true, emoji: true } } },
  });
}
export type PersonalExpenseWithCategory = Awaited<ReturnType<typeof getPersonalExpenses>>[number];

/** Labels used before per category, most-used first — e.g. "Swiggy", "Metro", "Netflix". */
export async function getPersonalLabelSuggestions(userId: string): Promise<Record<string, string[]>> {
  const used = await db
    .select({ categoryId: schema.personalExpenses.categoryId, label: schema.personalExpenses.label, n: sql<number>`count(*)` })
    .from(schema.personalExpenses)
    .where(and(eq(schema.personalExpenses.userId, userId), sql`${schema.personalExpenses.label} is not null`))
    .groupBy(schema.personalExpenses.categoryId, schema.personalExpenses.label)
    .orderBy(desc(sql`count(*)`));
  const out: Record<string, string[]> = {};
  for (const u of used) {
    if (!u.label) continue;
    (out[u.categoryId] ??= []).push(u.label);
  }
  return out;
}

/** Category ids ordered by most recent use, for chip ordering in the add form. */
export async function getCategoryRecency(userId: string) {
  const rows = await db
    .select({ categoryId: schema.personalExpenses.categoryId, last: sql<number>`max(${schema.personalExpenses.createdAt})` })
    .from(schema.personalExpenses)
    .where(eq(schema.personalExpenses.userId, userId))
    .groupBy(schema.personalExpenses.categoryId);
  return new Map(rows.map((r) => [r.categoryId, Number(r.last ?? 0)]));
}
