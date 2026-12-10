/**
 * Deleting an account against a real (in-memory) SQLite: what goes, what other people keep, and
 * the household rules (an owner hands over first; a household only you were ever in goes with you).
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});
vi.mock("server-only", () => ({}));

import type { UserContext } from "@wepaid/core/application/context";
import { FORMER_MEMBER_NAME } from "@wepaid/core/application/ports/accounts";
import { createUseCases } from "@wepaid/core/application/use-cases";
import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";
import { drizzleRepositories } from "@/infrastructure/repositories";

const app = createUseCases(drizzleRepositories);
const userOf = (id: string, name: string): UserContext => ({ userId: id, user: { id, name, email: `${id}@demo.local` } });
const asha = userOf("u-asha", "Asha");
const bharat = userOf("u-bharat", "Bharat");
const confirm = (u: UserContext) => ({ confirmEmail: u.user.email.toUpperCase() });

beforeAll(async () => {
  await runMigrations();
});

beforeEach(async () => {
  for (const t of [
    schema.sharedExpenseShares, schema.sharedExpenses, schema.settlements, schema.friendGroupMembers, schema.friendGroups, schema.friendships,
    schema.expenseParticipants, schema.expenses, schema.items, schema.memberPeriods, schema.members, schema.households,
    schema.personalExpenses, schema.personalCategories, schema.personalProfiles, schema.session, schema.account, schema.user,
  ]) {
    await db.delete(t);
  }
  for (const u of [asha, bharat]) {
    await db.insert(schema.user).values({ id: u.userId, name: u.user.name, email: u.user.email });
    await db.insert(schema.account).values({ id: `acc-${u.userId}`, accountId: u.userId, providerId: "credential", userId: u.userId, password: "x" });
  }
});

const userRow = async (id: string) => (await db.select().from(schema.user).where(eq(schema.user.id, id)))[0];

describe("deleting an account", () => {
  it("needs your email typed as confirmation", async () => {
    await expect(app.account.delete(asha, { confirmEmail: "someone@else" })).rejects.toMatchObject({ status: 400 });
    expect((await userRow("u-asha")).name).toBe("Asha");
  });

  it("alone: the household, your own ledger and your sign-in all go", async () => {
    const { household } = await app.household.create(asha, { name: "Solo", currency: "INR" });
    const ctx = (await app.household.membershipOf(asha))!;
    const item = await app.items.create(ctx, { name: "Bike", category: "vehicle", emoji: "🚲" });
    await app.expenses.create(ctx, { itemId: item.id, paidByMemberId: ctx.member.id, amount: "100", date: "2026-09-01" });
    const personal = await app.personal.withProfile(asha);
    const [category] = await app.personal.listCategories(personal);
    await app.personal.createExpense(personal, { categoryId: category.id, amount: "50", date: "2026-09-01" });

    await app.account.delete(asha, confirm(asha));

    expect(await db.select().from(schema.households).where(eq(schema.households.id, household.id))).toEqual([]);
    expect(await db.select().from(schema.expenses)).toEqual([]);
    expect(await db.select().from(schema.personalExpenses).where(eq(schema.personalExpenses.userId, "u-asha"))).toEqual([]);
    expect(await db.select().from(schema.account).where(eq(schema.account.userId, "u-asha"))).toEqual([]);
    expect(await userRow("u-asha")).toMatchObject({ name: FORMER_MEMBER_NAME, email: "deleted-u-asha@deleted.invalid" });
    // The other person is untouched.
    expect((await userRow("u-bharat")).name).toBe("Bharat");
  });

  it("an owner with members hands over first; then the household keeps its history under 'Former member'", async () => {
    const { household } = await app.household.create(asha, { name: "Home", currency: "INR" });
    await app.household.join(bharat, { code: household.inviteCode });
    const ashaCtx = (await app.household.membershipOf(asha))!;
    const item = await app.items.create(ashaCtx, { name: "Car", category: "vehicle", emoji: "🚗" });
    await app.expenses.create(ashaCtx, { itemId: item.id, paidByMemberId: ashaCtx.member.id, amount: "900", date: "2026-09-01" });

    await expect(app.account.delete(asha, confirm(asha))).rejects.toMatchObject({ status: 409 });

    const bharatMember = (await app.household.membershipOf(bharat))!.member;
    await app.household.transferOwnership(ashaCtx, bharatMember.id);
    await app.account.delete(asha, confirm(asha));

    const bharatCtx = (await app.household.membershipOf(bharat))!;
    expect(bharatCtx.member.role).toBe("owner");
    const expenses = await app.expenses.list(bharatCtx);
    expect(expenses).toHaveLength(1);
    expect(expenses[0].paidBy.displayName).toBe(FORMER_MEMBER_NAME);
    expect(await app.household.membershipOf(asha)).toBeNull();
  });

  it("shared expenses and settlements stay for the other person", async () => {
    await app.friends.requestFriend(asha, { email: bharat.user.email });
    const [request] = (await app.friends.overview(bharat)).incoming;
    await app.friends.respondToRequest(bharat, request.friendshipId, true);
    await app.friends.createExpense(asha, {
      paidByUserId: "u-asha", amount: "300", currency: "INR", date: "2026-09-01", splitMode: "equal",
      participants: [{ userId: "u-asha" }, { userId: "u-bharat" }],
    });

    await app.account.delete(asha, confirm(asha));

    expect(await db.select().from(schema.friendships)).toEqual([]);
    expect(await db.select().from(schema.sharedExpenses)).toHaveLength(1);
    expect(await db.select().from(schema.sharedExpenseShares)).toHaveLength(2);
  });
});
