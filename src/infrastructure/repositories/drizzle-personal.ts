import "server-only";

import { and, asc, count, desc, eq, or, sql } from "drizzle-orm";
import type { PersonalExpenseFilters, PersonalRepository } from "@wepaid/core/application/ports/repositories";
import { DEFAULT_PERSONAL_CATEGORIES } from "@wepaid/core/domain/constants";
import { monthRange } from "@wepaid/core/domain/dates";
import { db, schema } from "@/infrastructure/db/client";
import { MIN_LABEL_USES, foldLabels } from "@/infrastructure/repositories/labels";
import { containsText } from "@/infrastructure/repositories/like";

function conditions(userId: string, f: PersonalExpenseFilters) {
  const conds = [eq(schema.personalExpenses.userId, userId)];
  if (f.categoryId) conds.push(eq(schema.personalExpenses.categoryId, f.categoryId));
  if (f.month) {
    const { from, to } = monthRange(f.month);
    conds.push(sql`${schema.personalExpenses.date} between ${from} and ${to}`);
  }
  if (f.q) conds.push(or(containsText(schema.personalExpenses.label, f.q), containsText(schema.personalExpenses.note, f.q))!);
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
  /**
   * Creates the profile with starter categories on first use. Idempotent and
   * atomic: when two first requests race (a page and /api/v1/me, two tabs),
   * both get the one profile and a single set of starter categories.
   */
  async ensureProfile(userId, defaultCurrency) {
    const find = () => db.query.personalProfiles.findFirst({ where: eq(schema.personalProfiles.userId, userId) });
    const existing = await find();
    if (existing) return existing;
    const createdAt = Date.now();
    const starters = DEFAULT_PERSONAL_CATEGORIES.map(
      (c, i) => sql`(${crypto.randomUUID()}, ${userId}, ${c.name}, ${c.emoji}, ${i}, ${createdAt})`,
    );
    // One batch = one transaction. The categories go in as a single statement
    // that only seeds a user with none yet, so the loser of a race adds nothing.
    await db.batch([
      db.insert(schema.personalProfiles).values({ userId, currency: defaultCurrency }).onConflictDoNothing(),
      db.run(sql`insert into ${schema.personalCategories} (id, user_id, name, emoji, sort_order, created_at)
        select * from (values ${sql.join(starters, sql`, `)})
        where not exists (select 1 from ${schema.personalCategories} where user_id = ${userId})`),
    ]);
    return (await find())!;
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
      orderBy: [desc(schema.personalExpenses.date), desc(schema.personalExpenses.createdAt), desc(schema.personalExpenses.id)],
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
  /** Per category: labels used at least twice, case-insensitively, most-used first. */
  async labelSuggestions(userId) {
    const used = await db
      .select({ categoryId: schema.personalExpenses.categoryId, label: schema.personalExpenses.label, n: sql<number>`count(*)` })
      .from(schema.personalExpenses)
      .where(and(eq(schema.personalExpenses.userId, userId), sql`${schema.personalExpenses.label} is not null`))
      .groupBy(schema.personalExpenses.categoryId, schema.personalExpenses.label);
    const raw: Record<string, { label: string; n: number }[]> = {};
    for (const u of used) if (u.label) (raw[u.categoryId] ??= []).push({ label: u.label, n: Number(u.n) });
    const out: Record<string, string[]> = {};
    for (const [categoryId, rows] of Object.entries(raw)) {
      const repeated = foldLabels(rows).filter((l) => l.n >= MIN_LABEL_USES);
      if (repeated.length) out[categoryId] = repeated.map((l) => l.label);
    }
    return out;
  },
};
