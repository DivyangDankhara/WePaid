import "server-only";

import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import type { PersonalExpenseFilters, PersonalRepository } from "@/application/ports/repositories";
import { DEFAULT_PERSONAL_CATEGORIES } from "@/domain/constants";
import { monthRange } from "@/domain/dates";
import { db, schema } from "@/infrastructure/db/client";

function conditions(userId: string, f: PersonalExpenseFilters) {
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
  return and(...conds);
}

export const drizzlePersonal: PersonalRepository = {
  async aggregate(userId, f = {}) {
    const [row] = await db
      .select({ total: sql<number>`coalesce(sum(${schema.personalExpenses.amountMinor}), 0)`, count: sql<number>`count(*)` })
      .from(schema.personalExpenses)
      .where(conditions(userId, f));
    return { total: Number(row.total), count: Number(row.count) };
  },
  async months(userId) {
    const rows = await db
      .selectDistinct({ month: sql<string>`substr(${schema.personalExpenses.date}, 1, 7)` })
      .from(schema.personalExpenses)
      .where(eq(schema.personalExpenses.userId, userId));
    return rows.map((r) => r.month).sort().reverse();
  },
  /** Creates the profile with starter categories on first use. */
  async ensureProfile(userId, defaultCurrency) {
    const existing = await db.query.personalProfiles.findFirst({ where: eq(schema.personalProfiles.userId, userId) });
    if (existing) return existing;
    const [profile] = await db.insert(schema.personalProfiles).values({ userId, currency: defaultCurrency }).returning();
    await db
      .insert(schema.personalCategories)
      .values(DEFAULT_PERSONAL_CATEGORIES.map((c, i) => ({ userId, name: c.name, emoji: c.emoji, sortOrder: i })));
    return profile;
  },
  async updateProfile(userId, patch) {
    const [row] = await db.update(schema.personalProfiles).set(patch).where(eq(schema.personalProfiles.userId, userId)).returning();
    return row;
  },
  listCategories: (userId, opts = {}) =>
    db.query.personalCategories.findMany({
      where: opts.includeArchived
        ? eq(schema.personalCategories.userId, userId)
        : and(eq(schema.personalCategories.userId, userId), eq(schema.personalCategories.isArchived, false)),
      orderBy: [asc(schema.personalCategories.isArchived), asc(schema.personalCategories.sortOrder), asc(schema.personalCategories.name)],
    }),
  findCategory: (id, userId) =>
    db.query.personalCategories
      .findFirst({ where: and(eq(schema.personalCategories.id, id), eq(schema.personalCategories.userId, userId)) })
      .then((r) => r ?? null),
  async countCategories(userId) {
    const [{ n }] = await db.select({ n: count() }).from(schema.personalCategories).where(eq(schema.personalCategories.userId, userId));
    return n;
  },
  async createCategory(data) {
    const [row] = await db.insert(schema.personalCategories).values(data).returning();
    return row;
  },
  async updateCategory(id, patch) {
    const [row] = await db.update(schema.personalCategories).set(patch).where(eq(schema.personalCategories.id, id)).returning();
    return row;
  },
  async deleteCategory(id) {
    await db.delete(schema.personalCategories).where(eq(schema.personalCategories.id, id));
  },
  async countCategoryExpenses(categoryId) {
    const [{ n }] = await db.select({ n: count() }).from(schema.personalExpenses).where(eq(schema.personalExpenses.categoryId, categoryId));
    return n;
  },
  async categoryRecency(userId) {
    const rows = await db
      .select({ categoryId: schema.personalExpenses.categoryId, last: sql<number>`max(${schema.personalExpenses.createdAt})` })
      .from(schema.personalExpenses)
      .where(eq(schema.personalExpenses.userId, userId))
      .groupBy(schema.personalExpenses.categoryId);
    return new Map(rows.map((r) => [r.categoryId, Number(r.last ?? 0)]));
  },
  listExpenses(userId, f = {}) {
    return db.query.personalExpenses.findMany({
      where: conditions(userId, f),
      orderBy: [desc(schema.personalExpenses.date), desc(schema.personalExpenses.createdAt)],
      limit: f.limit ?? 200,
      offset: f.offset ?? 0,
      with: { category: { columns: { id: true, name: true, emoji: true } } },
    });
  },
  findExpense: (id, userId) =>
    db.query.personalExpenses
      .findFirst({
        where: and(eq(schema.personalExpenses.id, id), eq(schema.personalExpenses.userId, userId)),
        with: { category: { columns: { id: true, name: true, emoji: true } } },
      })
      .then((r) => r ?? null),
  async rows(userId) {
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
    // Shaped like household rows so the same pure stats apply: itemId = category, payer = user.
    return rows.map((r) => ({ ...r, itemId: r.categoryId, paidByMemberId: userId }));
  },
  async createExpense(data) {
    const [row] = await db.insert(schema.personalExpenses).values(data).returning();
    return row;
  },
  async updateExpense(id, patch) {
    const [row] = await db.update(schema.personalExpenses).set(patch).where(eq(schema.personalExpenses.id, id)).returning();
    return row;
  },
  async deleteExpense(id, userId) {
    const deleted = await db
      .delete(schema.personalExpenses)
      .where(and(eq(schema.personalExpenses.id, id), eq(schema.personalExpenses.userId, userId)))
      .returning({ id: schema.personalExpenses.id });
    return deleted.length > 0;
  },
  async labelSuggestions(userId) {
    const used = await db
      .select({ categoryId: schema.personalExpenses.categoryId, label: schema.personalExpenses.label, n: sql<number>`count(*)` })
      .from(schema.personalExpenses)
      .where(and(eq(schema.personalExpenses.userId, userId), sql`${schema.personalExpenses.label} is not null`))
      .groupBy(schema.personalExpenses.categoryId, schema.personalExpenses.label)
      .orderBy(desc(sql`count(*)`));
    const out: Record<string, string[]> = {};
    for (const u of used) if (u.label) (out[u.categoryId] ??= []).push(u.label);
    return out;
  },
};
