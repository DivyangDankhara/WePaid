/**
 * The friends server actions against a real (in-memory) SQLite: the whole flow a person goes
 * through (request, accept, share, settle, undo, remove), with only Next.js plumbing faked.
 * Every action must turn a refusal into an ordinary failed result, never a thrown error.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});

const session = vi.hoisted(() => ({ userId: "u-asha" }));
const NAMES: Record<string, string> = { "u-asha": "Asha", "u-bharat": "Bharat", "u-chitra": "Chitra" };

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/interface/web/session", () => ({
  requireUser: async () => ({ userId: session.userId, user: { id: session.userId, name: NAMES[session.userId], email: `${session.userId}@demo.local` } }),
}));

import type { UserContext } from "@wepaid/core/application/context";
import { createUseCases } from "@wepaid/core/application/use-cases";
import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";
import { drizzleRepositories } from "@/infrastructure/repositories";
import {
  createGroup,
  createSharedExpense,
  deleteGroup,
  deleteSettlement,
  deleteSharedExpense,
  recordSettlement,
  removeFriend,
  respondToFriendRequest,
  sendFriendRequest,
  updateSharedExpense,
} from "./friends";

const app = createUseCases(drizzleRepositories);
const ctxOf = (userId: string): UserContext => ({ userId, user: { id: userId, name: NAMES[userId], email: `${userId}@demo.local` } });
const as = (userId: string) => {
  session.userId = userId;
};
const balanceWith = async (viewer: string, other: string) =>
  (await app.friends.overview(ctxOf(viewer))).friends.find((f) => f.userId === other)?.balances ?? [];

const dinner = (amount = "300") => ({
  paidByUserId: "u-asha",
  amount,
  currency: "INR",
  date: "2026-09-20",
  label: "Dinner",
  splitMode: "equal" as const,
  participants: [{ userId: "u-asha" }, { userId: "u-bharat" }],
});

beforeAll(async () => {
  await runMigrations();
});

beforeEach(async () => {
  for (const t of [schema.sharedExpenseShares, schema.sharedExpenses, schema.settlements, schema.friendGroupMembers, schema.friendGroups, schema.friendships, schema.personalProfiles, schema.user]) {
    await db.delete(t);
  }
  for (const id of Object.keys(NAMES)) {
    await db.insert(schema.user).values({ id, name: NAMES[id], email: `${id}@demo.local` });
  }
  as("u-asha");
});

async function befriend() {
  as("u-asha");
  expect(await sendFriendRequest({ email: "u-bharat@demo.local" })).toEqual({ ok: true, data: { status: "sent" } });
  as("u-bharat");
  const [request] = (await app.friends.overview(ctxOf("u-bharat"))).incoming;
  expect(await respondToFriendRequest(request.friendshipId, true)).toEqual({ ok: true });
  as("u-asha");
  return request.friendshipId;
}

describe("friends actions", () => {
  it("request → accept → share → settle → undo → remove", async () => {
    const friendshipId = await befriend();

    const created = await createSharedExpense(dinner());
    expect(created.ok).toBe(true);
    expect(await balanceWith("u-asha", "u-bharat")).toEqual([{ currency: "INR", amountMinor: 15000 }]);

    const id = (created as { ok: true; data: { id: string } }).data.id;
    expect(await updateSharedExpense(id, dinner("500"))).toEqual({ ok: true });
    expect(await balanceWith("u-asha", "u-bharat")).toEqual([{ currency: "INR", amountMinor: 25000 }]);

    const settled = await recordSettlement({ otherUserId: "u-bharat", direction: "theyPaidMe", amount: "250", currency: "INR", date: "2026-09-21" });
    expect(settled.ok).toBe(true);
    expect(await balanceWith("u-asha", "u-bharat")).toEqual([]);

    expect(await deleteSettlement((settled as { ok: true; data: { id: string } }).data.id)).toEqual({ ok: true });
    expect(await balanceWith("u-asha", "u-bharat")).toEqual([{ currency: "INR", amountMinor: 25000 }]);

    expect(await deleteSharedExpense(id)).toEqual({ ok: true });
    expect(await removeFriend(friendshipId)).toEqual({ ok: true });
    expect((await app.friends.overview(ctxOf("u-asha"))).friends.map((f) => f.userId)).not.toContain("u-bharat");
  });

  it("groups: create with a friend, then delete", async () => {
    await befriend();
    const group = await createGroup({ name: "Goa", emoji: "🏖️", currency: "INR", memberIds: ["u-bharat"] });
    expect(group.ok).toBe(true);
    expect(await deleteGroup((group as { ok: true; data: { id: string } }).data.id)).toEqual({ ok: true });
  });

  it("refusals come back as failed results, not thrown errors", async () => {
    // Not friends yet: no sharing with a stranger.
    expect((await createSharedExpense(dinner())).ok).toBe(false);
    expect((await sendFriendRequest({ email: "not-an-email" })).ok).toBe(false);
    expect((await respondToFriendRequest("no-such-request", true)).ok).toBe(false);
    expect((await removeFriend("no-such-friendship")).ok).toBe(false);
    expect((await deleteSettlement("no-such-settlement")).ok).toBe(false);
    expect((await deleteSharedExpense(42 as unknown as string)).ok).toBe(false);

    // Someone else's expense can't be touched by a person who isn't on it.
    await befriend();
    const created = (await createSharedExpense(dinner())) as { ok: true; data: { id: string } };
    as("u-chitra");
    expect((await deleteSharedExpense(created.data.id)).ok).toBe(false);
    expect((await updateSharedExpense(created.data.id, dinner("1"))).ok).toBe(false);
  });
});

describe("friend request from a person's page", () => {
  it("works for someone you share history with, and is 404 for a stranger", async () => {
    const { sendFriendRequestTo } = await import("./friends");
    const friendshipId = await befriend();
    await createSharedExpense(dinner());
    // Square up (removing a friend needs that), then remove: the history stays, the friendship goes.
    await recordSettlement({ otherUserId: "u-bharat", direction: "theyPaidMe", amount: "150", currency: "INR", date: "2026-09-21" });
    expect(await removeFriend(friendshipId)).toEqual({ ok: true });
    expect(await sendFriendRequestTo("u-bharat")).toEqual({ ok: true, data: { status: "sent" } });
    const stranger = await sendFriendRequestTo("u-chitra");
    expect(stranger).toMatchObject({ ok: false });
  });
});
