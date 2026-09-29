/**
 * Household items: purchase prices go through the one money parser, and a
 * PATCH only touches the fields it sends.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});
vi.mock("server-only", () => ({}));

import type { MemberContext, UserContext } from "@wepaid/core/application/context";
import { createUseCases } from "@wepaid/core/application/use-cases";
import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";
import { drizzleRepositories } from "@/infrastructure/repositories";

const app = createUseCases(drizzleRepositories);

const userOf = (id: string, name: string): UserContext => ({ userId: id, user: { id, name, email: `${id}@demo.local` } });
const me = userOf("u-me", "Me");
const jp = userOf("u-jp", "Kenji");

let ctx: MemberContext;
let jpCtx: MemberContext;

beforeAll(async () => {
  await runMigrations();
});

beforeEach(async () => {
  for (const t of [schema.expenseParticipants, schema.expenses, schema.items, schema.members, schema.households, schema.personalProfiles, schema.user]) {
    await db.delete(t);
  }
  for (const u of [me, jp]) await db.insert(schema.user).values({ id: u.userId, name: u.user.name, email: u.user.email });
  await app.household.create(me, { name: "Home", currency: "INR" });
  await app.household.create(jp, { name: "Tokyo", currency: "JPY" });
  ctx = (await app.household.membershipOf(me))!;
  jpCtx = (await app.household.membershipOf(jp))!;
});

const swift = { name: "Swift", category: "vehicle", emoji: "🚗", purchasePrice: "6,50,000", purchaseDate: "2023-04-15", notes: "White" } as const;

describe("purchase price", () => {
  it("is parsed in the household's currency", async () => {
    expect((await app.items.create(ctx, swift)).purchasePriceMinor).toBe(65_000_000);
    expect((await app.items.create(jpCtx, { ...swift, purchasePrice: "1500" })).purchasePriceMinor).toBe(1500);
  });

  it("rejects decimals in a zero-decimal currency instead of dropping the price", async () => {
    await expect(app.items.create(jpCtx, { ...swift, purchasePrice: "1500.50" })).rejects.toMatchObject({
      status: 400,
      fieldErrors: { purchasePrice: ["JPY amounts have no decimals"] },
    });
    const item = await app.items.create(jpCtx, { ...swift, purchasePrice: "1500" });
    await expect(app.items.update(jpCtx, item.id, { purchasePrice: "1500.50" })).rejects.toMatchObject({ status: 400 });
    expect((await app.items.get(jpCtx, item.id)).purchasePriceMinor).toBe(1500);
  });

  it("rejects junk, zero and over-cap prices; blank means none", async () => {
    for (const purchasePrice of ["1e3", "0", "99999999999999"]) {
      await expect(app.items.create(ctx, { ...swift, purchasePrice })).rejects.toMatchObject({ status: 400 });
    }
    expect((await app.items.create(ctx, { ...swift, purchasePrice: "" })).purchasePriceMinor).toBeNull();
  });
});

describe("PATCH is partial", () => {
  it("keeps every field it does not send", async () => {
    const item = await app.items.create(ctx, swift);
    const renamed = await app.items.update(ctx, item.id, { name: "Swift VXi" });
    expect(renamed).toMatchObject({
      name: "Swift VXi",
      category: "vehicle",
      emoji: "🚗",
      purchasePriceMinor: 65_000_000,
      purchaseDate: "2023-04-15",
      notes: "White",
    });

    const recategorised = await app.items.update(ctx, item.id, { name: "Swift", category: "other", emoji: "🚙" });
    expect(recategorised).toMatchObject({ purchasePriceMinor: 65_000_000, purchaseDate: "2023-04-15" });
  });

  it("clears optional fields only when sent as null or blank", async () => {
    const item = await app.items.create(ctx, swift);
    const cleared = await app.items.update(ctx, item.id, { purchasePrice: null, purchaseDate: null, notes: "" });
    expect(cleared).toMatchObject({ name: "Swift", purchasePriceMinor: null, purchaseDate: null, notes: null });
  });

  it("still validates what it does send, and an empty patch changes nothing", async () => {
    const item = await app.items.create(ctx, swift);
    await expect(app.items.update(ctx, item.id, { name: "" })).rejects.toMatchObject({ status: 400 });
    await expect(app.items.update(ctx, item.id, { name: null })).rejects.toMatchObject({ status: 400 });
    await expect(app.items.update(ctx, item.id, { category: "boat" })).rejects.toMatchObject({ status: 400 });
    expect(await app.items.update(ctx, item.id, {})).toMatchObject({ name: "Swift", purchasePriceMinor: 65_000_000 });
  });

  it("a full form save still replaces everything", async () => {
    const item = await app.items.create(ctx, swift);
    const saved = await app.items.update(ctx, item.id, { ...swift, purchasePrice: "", purchaseDate: "", notes: "" });
    expect(saved).toMatchObject({ purchasePriceMinor: null, purchaseDate: null, notes: null });
  });
});

describe("argument types", () => {
  it("only takes a real boolean for archived, and a string id", async () => {
    const item = await app.items.create(ctx, swift);
    await expect(app.items.setArchived(ctx, item.id, "no" as never)).rejects.toMatchObject({ status: 400 });
    await expect(app.items.setArchived(ctx, item.id, 1 as never)).rejects.toMatchObject({ status: 400 });
    expect((await app.items.get(ctx, item.id)).isArchived).toBe(false);
    for (const id of [{}, 42, "", null]) {
      await expect(app.items.get(ctx, id as never)).rejects.toMatchObject({ status: 400 });
      await expect(app.items.delete(ctx, id as never)).rejects.toMatchObject({ status: 400 });
    }
    expect((await app.items.setArchived(ctx, item.id, true)).isArchived).toBe(true);
  });
});
