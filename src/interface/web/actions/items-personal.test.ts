/**
 * Item and personal-ledger server actions: where they redirect, and that they
 * refuse arguments of the wrong type (a server action is a public endpoint —
 * the TypeScript signature is not enforced over the wire).
 * Real use cases on an in-memory SQLite; only the Next.js plumbing is mocked.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});

class RedirectSignal extends Error {
  constructor(
    public url: string,
    public type?: string,
  ) {
    super(`redirect:${url}`);
  }
}

const session = vi.hoisted(() => ({ ctx: null as unknown }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string, type?: string) => {
    throw new RedirectSignal(url, type);
  },
}));
vi.mock("@/interface/web/session", async () => {
  const { app } = await import("@/interface/app");
  const ctx = () => session.ctx as Parameters<typeof app.personal.withProfile>[0];
  return {
    requireMember: async () => session.ctx,
    requireUser: async () => session.ctx,
    requirePersonal: async () => app.personal.withProfile(ctx()),
  };
});

import type { MemberContext, UserContext } from "@wepaid/core/application/context";
import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";
import { app } from "@/interface/app";
import { createItem, deleteItem, setItemArchived, updateItem } from "./items";
import { deleteCategory, deletePersonalExpense, setCategoryArchived } from "./personal";

const alex: UserContext = { userId: "u-alex", user: { id: "u-alex", name: "Alex", email: "alex@x" } };
let ctx: MemberContext;

const geyser = { name: "Geyser", category: "appliance", emoji: "🚿" } as const;

async function redirectOf(p: Promise<unknown>) {
  const error = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(RedirectSignal);
  return error as RedirectSignal;
}

beforeAll(async () => {
  await runMigrations();
  await db.insert(schema.user).values({ id: alex.userId, name: "Alex", email: "alex@x" });
  await app.household.create(alex, { name: "Home", currency: "INR" });
  ctx = (await app.household.membershipOf(alex))!;
});

beforeEach(() => {
  session.ctx = ctx;
});

describe("createItem", () => {
  it("opens the new item", async () => {
    const r = await redirectOf(createItem(geyser));
    const created = (await app.items.list(ctx)).find((i) => r.url === `/items/${i.id}`);
    expect(created?.name).toBe("Geyser");
  });

  it("goes on to add an expense for it when asked, and nowhere else", async () => {
    const r = await redirectOf(createItem({ ...geyser, name: "Car" }, "expense"));
    const car = (await app.items.list(ctx)).find((i) => i.name === "Car")!;
    expect(r.url).toBe(`/expenses/new?item=${car.id}`);

    // Anything other than "expense" is the default — never a redirect target.
    const odd = await redirectOf(createItem({ ...geyser, name: "Bike" }, "https://evil.example" as "expense"));
    expect(odd.url).toMatch(/^\/items\/[\w-]+$/);
  });
});

describe("deleteItem", () => {
  it("replaces the history entry, so Back doesn't land on the deleted item", async () => {
    const item = await app.items.create(ctx, { ...geyser, name: "Old kettle" });
    const r = await redirectOf(deleteItem(item.id));
    expect(r).toMatchObject({ url: "/items", type: "replace" });
  });
});

describe("item edits through the action", () => {
  it("still behaves like a full save from the form", async () => {
    const item = await app.items.create(ctx, { ...geyser, name: "Fridge", purchasePrice: "20,000" });
    expect(await updateItem(item.id, { ...geyser, name: "Fridge", purchasePrice: "" })).toMatchObject({ ok: true });
    expect((await app.items.get(ctx, item.id)).purchasePriceMinor).toBeNull();
    expect(await setItemArchived(item.id, true)).toMatchObject({ ok: true });
  });
});

describe("argument types over the wire", () => {
  it("setItemArchived refuses a string where a boolean belongs, instead of treating it as true", async () => {
    const item = await app.items.create(ctx, { ...geyser, name: "Heater" });
    expect(await setItemArchived(item.id, "no" as never)).toMatchObject({ ok: false, fieldErrors: { archived: expect.any(Array) } });
    expect((await app.items.get(ctx, item.id)).isArchived).toBe(false);
    expect(await setItemArchived({ id: item.id } as never, true)).toMatchObject({ ok: false });
  });

  it("personal actions refuse wrong types with a failure result, not a crash", async () => {
    const personal = await app.personal.withProfile(ctx);
    const [category] = await app.personal.listCategories(personal);
    expect(await setCategoryArchived(category.id, "false" as never)).toMatchObject({ ok: false });
    expect((await app.personal.listCategories(personal)).some((c) => c.id === category.id)).toBe(true);
    expect(await deleteCategory(42 as never)).toMatchObject({ ok: false });
    expect(await deletePersonalExpense(null as never)).toMatchObject({ ok: false });
  });
});
