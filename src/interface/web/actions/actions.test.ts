/**
 * Server actions against a real (in-memory) SQLite with the real migrations.
 * Only the Next.js request plumbing is mocked: the session, redirect, revalidate.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

// Must run before the hoisted imports evaluate, or @/db opens the real dev database.
vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});

class RedirectSignal extends Error {
  constructor(public url: string) {
    super(`redirect:${url}`);
  }
}

const session = vi.hoisted(() => ({
  current: null as null | { member: unknown; household: unknown; householdId: string },
  userId: "u-alex",
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
}));
vi.mock("@/interface/web/session", async () => {
  const { drizzlePersonal } = await import("@/infrastructure/repositories/drizzle-personal");
  const ensurePersonalProfile = drizzlePersonal.ensureProfile;
  const memberCtx = () => {
    if (!session.current) throw new RedirectSignal("/login");
    const m = session.current.member as { userId?: string } | null;
    const userId = m?.userId ?? session.userId;
    return { ...session.current, userId, user: { id: userId, name: "x", email: "x@x" }, session: { user: { id: userId, name: "x", email: "x@x" } } };
  };
  return {
    requireMember: async () => memberCtx(),
    requireUser: async () => ({ userId: session.userId, user: { id: session.userId, name: "Alex", email: "alex@x" } }),
    getMembership: async () =>
      session.current?.member ? { session: {}, member: session.current.member, household: session.current.household } : { session: {}, member: null, household: null },
    requirePersonal: async () => {
      const c = memberCtx();
      const household = c.household as { currency: string };
      return { ...c, profile: await ensurePersonalProfile(c.userId, household.currency) };
    },
  };
});

import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";
import { createExpense, deleteExpense, updateExpense } from "./expenses";
import { createItem, deleteItem, setItemArchived } from "./items";
import { createHousehold, joinHousehold, leaveHousehold, removeMember } from "./household";
import { createCategory, createPersonalExpense, deleteCategory, deletePersonalExpense, setCategoryArchived, updatePersonalBudget, updatePersonalExpense } from "./personal";
const getPersonalCategories = drizzleRepositories.personal.listCategories;
const getPersonalExpenseRows = drizzleRepositories.personal.rows;
import { budgetStatus } from "@wepaid/core/domain/budget";
import { drizzleRepositories } from "@/infrastructure/repositories";
const getActiveMembers = drizzleRepositories.members.listActive;
const getExpenseRows = drizzleRepositories.expenses.rows;
import { memberTotals } from "@wepaid/core/domain/stats";

type Member = typeof schema.members.$inferSelect;
type Household = typeof schema.households.$inferSelect;

let hh: Household;
let otherHh: Household;
let alex: Member;
let sam: Member;
let carId: string;
let otherItemId: string;

const actAs = (m: Member, h: Household) => {
  session.current = { member: m, household: h, householdId: h.id };
};

beforeAll(async () => {
  await runMigrations();
  const now = new Date();
  await db.insert(schema.user).values([
    { id: "u-alex", name: "Alex", email: "alex@x", emailVerified: true, createdAt: now, updatedAt: now },
    { id: "u-sam", name: "Sam", email: "sam@x", emailVerified: true, createdAt: now, updatedAt: now },
    { id: "u-zed", name: "Zed", email: "zed@x", emailVerified: true, createdAt: now, updatedAt: now },
    { id: "u-solo", name: "Solo", email: "solo@x", emailVerified: true, createdAt: now, updatedAt: now },
  ]);
  [hh] = await db.insert(schema.households).values({ name: "Home", inviteCode: "AAAAAAAA" }).returning();
  [otherHh] = await db.insert(schema.households).values({ name: "Elsewhere", inviteCode: "BBBBBBBB" }).returning();
  [alex, sam] = await db
    .insert(schema.members)
    .values([
      { householdId: hh.id, userId: "u-alex", role: "owner", displayName: "Alex", color: "#2a78d6" },
      { householdId: hh.id, userId: "u-sam", role: "member", displayName: "Sam", color: "#b9480f" },
    ])
    .returning();
  await db.insert(schema.members).values({ householdId: otherHh.id, userId: "u-zed", role: "owner", displayName: "Zed", color: "#1baf7a" });
  const [car] = await db.insert(schema.items).values({ householdId: hh.id, name: "Car", category: "vehicle", emoji: "🚗" }).returning();
  carId = car.id;
  const [other] = await db.insert(schema.items).values({ householdId: otherHh.id, name: "Boat", category: "other", emoji: "⛵" }).returning();
  otherItemId = other.id;
});

describe("expenses", () => {
  let expenseId: string;

  it("creates with amount parsed to minor units and empty note normalised to null", async () => {
    actAs(alex, hh);
    const res = await createExpense({ itemId: carId, paidByMemberId: alex.id, amount: " 1,500.50 ", date: "2026-09-21", label: "Fuel", note: "" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expenseId = res.data.id;
    const row = await db.query.expenses.findFirst({ where: eq(schema.expenses.id, expenseId) });
    expect(row).toMatchObject({ amountMinor: 150050, label: "Fuel", note: null, householdId: hh.id, createdByMemberId: alex.id });
  });

  it("rejects zero, junk and future-proofs invalid dates", async () => {
    actAs(alex, hh);
    for (const amount of ["0", "abc", "-5", "1.234"]) {
      const res = await createExpense({ itemId: carId, paidByMemberId: alex.id, amount, date: "2026-09-21" });
      expect(res.ok, amount).toBe(false);
    }
    const bad = await createExpense({ itemId: carId, paidByMemberId: alex.id, amount: "10", date: "2026-02-30" });
    expect(bad.ok).toBe(false);
  });

  it("refuses items and payers from another household", async () => {
    actAs(alex, hh);
    const wrongItem = await createExpense({ itemId: otherItemId, paidByMemberId: alex.id, amount: "10", date: "2026-09-21" });
    expect(wrongItem).toMatchObject({ ok: false, fieldErrors: { itemId: expect.any(Array) } });
    const zed = await db.query.members.findFirst({ where: eq(schema.members.userId, "u-zed") });
    const wrongPayer = await createExpense({ itemId: carId, paidByMemberId: zed!.id, amount: "10", date: "2026-09-21" });
    expect(wrongPayer).toMatchObject({ ok: false, fieldErrors: { paidByMemberId: expect.any(Array) } });
  });

  it("any member can edit; the household scope still applies", async () => {
    actAs(sam, hh);
    const res = await updateExpense(expenseId, { itemId: carId, paidByMemberId: sam.id, amount: "1000", date: "2026-09-20", label: "Service" });
    expect(res.ok).toBe(true);
    const row = await db.query.expenses.findFirst({ where: eq(schema.expenses.id, expenseId) });
    expect(row).toMatchObject({ amountMinor: 100000, paidByMemberId: sam.id, label: "Service", date: "2026-09-20" });

    const zed = await db.query.members.findFirst({ where: eq(schema.members.userId, "u-zed") });
    actAs(zed!, otherHh);
    const foreign = await updateExpense(expenseId, { itemId: otherItemId, paidByMemberId: zed!.id, amount: "1", date: "2026-09-20" });
    expect(foreign).toMatchObject({ ok: false, error: "Expense not found" });
  });

  it("aggregates reflect writes", async () => {
    actAs(alex, hh);
    await createExpense({ itemId: carId, paidByMemberId: alex.id, amount: "3000", date: "2026-09-21", label: "Fuel" });
    const rows = await getExpenseRows(hh.id);
    const t = memberTotals(rows, [alex.id, sam.id]);
    expect(t.total).toBe(400000);
    expect(t.fairShare).toBe(200000);
    expect(t.members.find((m) => m.memberId === alex.id)?.delta).toBe(100000);
    expect(t.members.find((m) => m.memberId === sam.id)?.delta).toBe(-100000);
  });

  it("deletes once, then reports not found; other households cannot delete", async () => {
    const zed = await db.query.members.findFirst({ where: eq(schema.members.userId, "u-zed") });
    actAs(zed!, otherHh);
    expect(await deleteExpense(expenseId)).toMatchObject({ ok: false });
    actAs(alex, hh);
    expect(await deleteExpense(expenseId)).toMatchObject({ ok: true });
    expect(await deleteExpense(expenseId)).toMatchObject({ ok: false, error: "Expense not found" });
  });
});

describe("items", () => {
  it("create redirects to the new item and stores purchase price in minor units", async () => {
    actAs(alex, hh);
    await expect(
      createItem({ name: "Geyser", category: "appliance", emoji: "🚿", purchasePrice: "14,500", purchaseDate: "2024-10-20", notes: "" }),
    ).rejects.toBeInstanceOf(RedirectSignal);
    const row = await db.query.items.findFirst({ where: eq(schema.items.name, "Geyser") });
    expect(row).toMatchObject({ purchasePriceMinor: 1450000, purchaseDate: "2024-10-20", notes: null, householdId: hh.id });
  });

  it("archived items cannot take new expenses; items with expenses cannot be deleted", async () => {
    actAs(alex, hh);
    expect(await setItemArchived(carId, true)).toMatchObject({ ok: true });
    const blocked = await createExpense({ itemId: carId, paidByMemberId: alex.id, amount: "10", date: "2026-09-21" });
    expect(blocked.ok).toBe(false);
    expect(await setItemArchived(carId, false)).toMatchObject({ ok: true });
    expect(await deleteItem(carId)).toMatchObject({ ok: false, error: expect.stringContaining("archive") });
  });

  it("deleting an item from another household is refused", async () => {
    actAs(alex, hh);
    expect(await deleteItem(otherItemId)).toMatchObject({ ok: false, error: "Item not found" });
  });
});

describe("household", () => {
  it("refuses a second household for an existing member and unknown invite codes", async () => {
    actAs(alex, hh);
    expect(await createHousehold({ name: "Another", currency: "INR" })).toMatchObject({ ok: false });
    session.current = { member: null, household: null, householdId: "" };
    session.userId = "u-solo";
    expect(await joinHousehold({ code: "nope" })).toMatchObject({ ok: false });
    expect(await joinHousehold({ code: "ZZZZZZZZ" })).toMatchObject({ ok: false, fieldErrors: { code: expect.any(Array) } });
  });

  it("owner cannot leave while others remain; a member can; the last owner can", async () => {
    actAs(alex, hh);
    expect(await leaveHousehold()).toMatchObject({ ok: false, error: expect.stringContaining("Transfer ownership") });

    // Sam leaves → soft-removed, expenses untouched, redirected to onboarding.
    actAs(sam, hh);
    await expect(leaveHousehold()).rejects.toMatchObject({ url: "/onboarding" });
    const samRow = await db.query.members.findFirst({ where: eq(schema.members.id, sam.id) });
    expect(samRow?.leftAt).toBeInstanceOf(Date);

    // Alex is now alone and may leave. The last one out rotates the invite code —
    // an empty household must not stay open to whoever had the old one — and
    // gets the new code back instead of a redirect.
    actAs(alex, hh);
    const left = await leaveHousehold();
    expect(left).toMatchObject({ ok: true, data: { inviteCode: expect.stringMatching(/^[A-Z2-9]{8}$/) } });
    const newCode = left.ok ? left.data.inviteCode! : "";
    expect(newCode).not.toBe(hh.inviteCode);

    session.current = { member: null, household: null, householdId: "" };
    session.userId = "u-alex";
    expect(await joinHousehold({ code: hh.inviteCode })).toMatchObject({ ok: false }); // the old code is dead
    // Rejoining reactivates the same row, and with no other owner Alex is owner again.
    await expect(joinHousehold({ code: newCode })).rejects.toMatchObject({ url: "/home" });
    const back = await db.query.members.findFirst({ where: eq(schema.members.id, alex.id) });
    expect(back).toMatchObject({ leftAt: null, role: "owner" });

    // Put Sam back for the tests below — through the real join, so he gets a new membership period.
    session.current = { member: null, household: null, householdId: "" };
    session.userId = "u-sam";
    await expect(joinHousehold({ code: newCode })).rejects.toMatchObject({ url: "/home" });
    const samBack = await db.query.members.findFirst({ where: eq(schema.members.id, sam.id) });
    expect(samBack).toMatchObject({ leftAt: null, role: "member" });
  });

  it("only the owner can remove members, and removal is soft", async () => {
    actAs(sam, hh);
    expect(await removeMember(alex.id)).toMatchObject({ ok: false });
    actAs(alex, hh);
    expect(await removeMember(alex.id)).toMatchObject({ ok: false });
    expect(await removeMember(sam.id)).toMatchObject({ ok: true });
    const active = await getActiveMembers(hh.id);
    expect(active.map((m) => m.id)).toEqual([alex.id]);
    const gone = await db.query.members.findFirst({ where: eq(schema.members.id, sam.id) });
    expect(gone?.leftAt).toBeInstanceOf(Date);
  });
});

describe("personal ledger", () => {
  let foodId: string;
  let expenseId: string;

  it("is created with starter categories on first use, in the household currency", async () => {
    actAs(alex, hh);
    const cats = await (async () => {
      // any personal action provisions the profile
      await updatePersonalBudget({ monthlyBudget: "30,000", currency: "INR" });
      return getPersonalCategories("u-alex");
    })();
    expect(cats.length).toBeGreaterThanOrEqual(10);
    foodId = cats.find((c) => c.name.startsWith("Food"))!.id;
    const profile = await db.query.personalProfiles.findFirst({ where: eq(schema.personalProfiles.userId, "u-alex") });
    expect(profile).toMatchObject({ currency: "INR", monthlyBudgetMinor: 3000000 });
  });

  it("records an expense and keeps it out of the household ledger", async () => {
    actAs(alex, hh);
    const res = await createPersonalExpense({ categoryId: foodId, amount: "450", date: "2026-09-21", label: "Swiggy" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expenseId = res.data.id;
    const mine = await getPersonalExpenseRows("u-alex");
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ amountMinor: 45000, label: "Swiggy", itemId: foodId, paidByMemberId: "u-alex" });
    const household = await getExpenseRows(hh.id);
    expect(household.some((r) => r.amountMinor === 45000 && r.label === "Swiggy")).toBe(false);
  });

  it("another user cannot see, edit, or delete it — nor use my categories", async () => {
    actAs(sam, hh);
    expect(await getPersonalExpenseRows("u-sam")).toHaveLength(0);
    expect(await updatePersonalExpense(expenseId, { categoryId: foodId, amount: "1", date: "2026-09-21" })).toMatchObject({ ok: false });
    expect(await deletePersonalExpense(expenseId)).toMatchObject({ ok: false });
    const foreignCat = await createPersonalExpense({ categoryId: foodId, amount: "10", date: "2026-09-21" });
    expect(foreignCat).toMatchObject({ ok: false, fieldErrors: { categoryId: expect.any(Array) } });
    // and Sam's own ledger was provisioned separately
    expect((await getPersonalCategories("u-sam")).length).toBeGreaterThanOrEqual(10);
  });

  it("categories: budget stored in minor units, archived ones refuse new expenses, delete only when unused", async () => {
    actAs(alex, hh);
    const created = await createCategory({ name: "Coffee", emoji: "☕", monthlyBudget: "1,500" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const row = await db.query.personalCategories.findFirst({ where: eq(schema.personalCategories.id, created.data.id) });
    expect(row).toMatchObject({ name: "Coffee", monthlyBudgetMinor: 150000, userId: "u-alex" });

    expect(await setCategoryArchived(foodId, true)).toMatchObject({ ok: true });
    expect(await createPersonalExpense({ categoryId: foodId, amount: "10", date: "2026-09-21" })).toMatchObject({ ok: false });
    expect(await deleteCategory(foodId)).toMatchObject({ ok: false, error: expect.stringContaining("archive") });
    expect(await setCategoryArchived(foodId, false)).toMatchObject({ ok: true });
    expect(await deleteCategory(created.data.id)).toMatchObject({ ok: true });
  });

  it("budget pacing reflects the ledger", async () => {
    const rows = await getPersonalExpenseRows("u-alex");
    const spent = rows.filter((r) => r.date.startsWith("2026-09")).reduce((s, r) => s + r.amountMinor, 0);
    const status = budgetStatus(3000000, spent, "2026-09", "2026-09-21");
    expect(status.spent).toBe(45000);
    expect(status.remaining).toBe(2955000);
    expect(status.pace).toBe("under");
  });
});
