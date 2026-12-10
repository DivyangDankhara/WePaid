/**
 * The personal ledger: amounts and budgets use the one money parser in the
 * ledger's own currency, the profile is created once even when two first
 * requests race, and currency changes never rescale stored amounts.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});
vi.mock("server-only", () => ({}));

import type { UserContext } from "@wepaid/core/application/context";
import { createUseCases } from "@wepaid/core/application/use-cases";
import type { PersonalContext } from "@wepaid/core/application/use-cases/personal";
import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";
import { drizzleRepositories } from "@/infrastructure/repositories";

const app = createUseCases(drizzleRepositories);

const userOf = (id: string, name: string): UserContext => ({ userId: id, user: { id, name, email: `${id}@demo.local` } });
const me = userOf("u-me", "Me");

let ctx: PersonalContext;

beforeAll(async () => {
  await runMigrations();
});

beforeEach(async () => {
  for (const t of [schema.personalExpenses, schema.personalCategories, schema.personalProfiles, schema.members, schema.households, schema.user]) {
    await db.delete(t);
  }
  await db.insert(schema.user).values({ id: me.userId, name: me.user.name, email: me.user.email });
  ctx = await app.personal.withProfile(me);
});

/** A fresh context in another currency (the stored profile, not a stale copy). */
async function inCurrency(currency: string, monthlyBudget: string | null = null) {
  await app.personal.updateBudget(ctx, { currency, monthlyBudget });
  return app.personal.withProfile(me);
}

describe("amounts and budgets", () => {
  it("rejects junk and zero expense amounts", async () => {
    const [category] = await app.personal.listCategories(ctx);
    for (const amount of ["1e3", "0", "12abc"]) {
      await expect(app.personal.createExpense(ctx, { categoryId: category.id, amount, date: "2026-09-20" })).rejects.toMatchObject({ status: 400 });
    }
  });

  it("gives a field error for decimals in a zero-decimal currency instead of wiping the budget", async () => {
    const jpy = await inCurrency("JPY", "20000");
    expect(jpy.profile.monthlyBudgetMinor).toBe(20000);

    await expect(app.personal.updateBudget(jpy, { currency: "JPY", monthlyBudget: "20000.50" })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { monthlyBudget: ["JPY amounts have no decimals"] },
    });
    expect((await app.personal.withProfile(me)).profile.monthlyBudgetMinor).toBe(20000);

    const [category] = await app.personal.listCategories(jpy);
    await expect(app.personal.updateCategory(jpy, category.id, { name: category.name, emoji: category.emoji, monthlyBudget: "99.99" })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { monthlyBudget: ["JPY amounts have no decimals"] },
    });
    await expect(app.personal.createExpense(jpy, { categoryId: category.id, amount: "10.5", date: "2026-09-20" })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { amount: ["JPY amounts have no decimals"] },
    });
  });

  it("stores category budgets and clears them when blank", async () => {
    const category = await app.personal.createCategory(ctx, { name: "Books", emoji: "📚", monthlyBudget: "1,500.50" });
    expect(category.monthlyBudgetMinor).toBe(150050);
    const cleared = await app.personal.updateCategory(ctx, category.id, { name: "Books", emoji: "📚", monthlyBudget: "" });
    expect(cleared.monthlyBudgetMinor).toBeNull();
    await expect(app.personal.createCategory(ctx, { name: "Games", emoji: "🎮", monthlyBudget: "0" })).rejects.toMatchObject({ status: 400 });
  });

  it("a ledger opened before any household follows the household's currency while it is empty", async () => {
    expect(ctx.profile.currency).toBe("INR"); // opened with no household: the default
    await app.household.create(me, { name: "Flat", currency: "EUR" });
    expect((await app.personal.withProfile(me)).profile.currency).toBe("EUR");
  });

  it("a ledger with money in it keeps its currency when a household is created", async () => {
    const [category] = await app.personal.listCategories(ctx);
    await app.personal.createExpense(ctx, { categoryId: category.id, amount: "100", date: "2026-09-20" });
    await app.household.create(me, { name: "Flat", currency: "EUR" });
    expect((await app.personal.withProfile(me)).profile.currency).toBe("INR");
  });

  it("keeps a budget that a PATCH leaves out, and clears it only when sent empty", async () => {
    const category = await app.personal.createCategory(ctx, { name: "Books", emoji: "📚", monthlyBudget: "1500" });
    const renamed = await app.personal.updateCategory(ctx, category.id, { name: "Novels", emoji: "📚" });
    expect(renamed).toMatchObject({ name: "Novels", monthlyBudgetMinor: 150000 });
    expect((await app.personal.updateCategory(ctx, category.id, { name: "Novels", emoji: "📚", monthlyBudget: null })).monthlyBudgetMinor).toBeNull();

    const withBudget = await inCurrency("INR", "25000");
    const changed = await app.personal.updateBudget(withBudget, { currency: "USD" });
    expect(changed).toMatchObject({ currency: "USD", monthlyBudgetMinor: 2500000 });
    // To a currency without decimals, the budget keeps its face value: 25,000 stays 25,000.
    const yen = await app.personal.updateBudget(await app.personal.withProfile(me), { currency: "JPY" });
    expect(yen).toMatchObject({ currency: "JPY", monthlyBudgetMinor: 25000 });
  });
});

describe("first use", () => {
  it("creates one profile and one set of starter categories even when first requests race", async () => {
    await db.insert(schema.user).values({ id: "u-new", name: "New", email: "u-new@demo.local" });
    const fresh = userOf("u-new", "New");
    const contexts = await Promise.all([1, 2, 3, 4].map(() => app.personal.withProfile(fresh)));
    expect(new Set(contexts.map((c) => c.profile.userId))).toEqual(new Set(["u-new"]));

    const categories = await app.personal.listCategories(contexts[0], { includeArchived: true });
    expect(categories.length).toBeGreaterThan(0);
    expect(new Set(categories.map((c) => c.name)).size).toBe(categories.length);
    expect(categories.map((c) => c.sortOrder)).toEqual(categories.map((_, i) => i));
    expect(categories.every((c) => !c.isArchived && c.monthlyBudgetMinor === null)).toBe(true);
  });

  it("does not re-seed categories once the profile exists", async () => {
    const categories = await app.personal.listCategories(ctx);
    for (const c of categories) await app.personal.deleteCategory(ctx, c.id);
    await app.personal.withProfile(me);
    expect(await app.personal.listCategories(ctx, { includeArchived: true })).toEqual([]);
  });
});

describe("currency", () => {
  const firstCategory = async (c: PersonalContext) => (await app.personal.listCategories(c))[0];

  it("changes freely while nothing is recorded, re-reading the overall budget in the new currency", async () => {
    expect(await app.personal.allowedCurrencies(ctx)).toContain("JPY");
    const jpy = await inCurrency("JPY", "20000");
    expect(jpy.profile).toMatchObject({ currency: "JPY", monthlyBudgetMinor: 20000 });
  });

  it("blocks a change to a currency with different decimals once expenses exist", async () => {
    await app.personal.createExpense(ctx, { categoryId: (await firstCategory(ctx)).id, amount: "1500", date: "2026-09-20" });
    await expect(app.personal.updateBudget(ctx, { currency: "JPY", monthlyBudget: "" })).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("relabelled, not converted"),
    });
    expect((await app.personal.withProfile(me)).profile.currency).toBe("INR");
    expect(await app.personal.allowedCurrencies(ctx)).not.toContain("JPY");
  });

  it("blocks it once a category budget exists, even with no spending", async () => {
    const category = await firstCategory(ctx);
    await app.personal.updateCategory(ctx, category.id, { name: category.name, emoji: category.emoji, monthlyBudget: "5000" });
    await expect(app.personal.updateBudget(ctx, { currency: "JPY" })).rejects.toMatchObject({ status: 409 });
  });

  it("allows a relabel between currencies with the same decimals", async () => {
    await app.personal.createExpense(ctx, { categoryId: (await firstCategory(ctx)).id, amount: "1500", date: "2026-09-20" });
    expect(await app.personal.allowedCurrencies(ctx)).toEqual(expect.arrayContaining(["INR", "USD", "EUR"]));
    const usd = await inCurrency("USD", "300.50");
    expect(usd.profile).toMatchObject({ currency: "USD", monthlyBudgetMinor: 30050 });
    // Relabelled, not converted: the stored number is unchanged.
    expect((await app.personal.listExpenses(usd))[0].amountMinor).toBe(150000);
  });
});

describe("search and suggestions", () => {
  it("searches for % and _ literally, suggests repeated labels only, and rejects impossible months", async () => {
    const categoryId = (await app.personal.listCategories(ctx))[0].id;
    const add = (label: string) => app.personal.createExpense(ctx, { categoryId, amount: "10", date: "2026-09-20", label });
    await add("100% juice");
    await add("snack_box");
    await add("Coffee");
    await add("coffee");
    expect((await app.personal.listExpenses(ctx, { q: "%" })).map((e) => e.label)).toEqual(["100% juice"]);
    expect((await app.personal.listExpenses(ctx, { q: "_" })).map((e) => e.label)).toEqual(["snack_box"]);
    expect((await app.personal.labels(ctx))[categoryId]).toEqual(["Coffee"]);
    await expect(app.personal.listExpenses(ctx, { month: "2026-13" })).rejects.toMatchObject({ status: 400 });
  });
});

describe("argument types", () => {
  it("only takes a real boolean for archived, and string ids", async () => {
    const [category] = await app.personal.listCategories(ctx);
    await expect(app.personal.setCategoryArchived(ctx, category.id, "no" as never)).rejects.toMatchObject({ status: 400 });
    expect((await app.personal.listCategories(ctx)).map((c) => c.id)).toContain(category.id);
    for (const id of [{ id: category.id }, 7, ""]) {
      await expect(app.personal.deleteCategory(ctx, id as never)).rejects.toMatchObject({ status: 400 });
      await expect(app.personal.deleteExpense(ctx, id as never)).rejects.toMatchObject({ status: 400 });
      await expect(app.personal.getExpense(ctx, id as never)).rejects.toMatchObject({ status: 400 });
    }
  });
});

describe("categories", () => {
  it("refuses a second category with the same name, in any case, archived ones included", async () => {
    const books = await app.personal.createCategory(ctx, { name: "Books", emoji: "📚" });
    await expect(app.personal.createCategory(ctx, { name: " books ", emoji: "📖" })).rejects.toMatchObject({ status: 400 });
    await app.personal.setCategoryArchived(ctx, books.id, true);
    await expect(app.personal.createCategory(ctx, { name: "BOOKS", emoji: "📖" })).rejects.toMatchObject({ status: 400 });
    // Renaming to its own name is fine.
    await app.personal.updateCategory(ctx, books.id, { name: "Books", emoji: "📕" });
  });

  it("lists only archived categories without expenses as deletable", async () => {
    const used = await app.personal.createCategory(ctx, { name: "Used", emoji: "🧾" });
    const unused = await app.personal.createCategory(ctx, { name: "Unused", emoji: "🗑️" });
    await app.personal.createExpense(ctx, { categoryId: used.id, amount: "10", date: "2026-09-20" });
    await app.personal.setCategoryArchived(ctx, used.id, true);
    await app.personal.setCategoryArchived(ctx, unused.id, true);
    expect(await app.personal.deletableCategoryIds(ctx)).toEqual([unused.id]);
  });
});
