/**
 * Friend use cases against a real (in-memory) SQLite with the real migrations.
 * These cover the two rules the feature stands on: you cannot name someone who
 * has not agreed to be named, and a shared expense never leaks — not to the
 * household, and not to people who are not on it.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});
vi.mock("server-only", () => ({}));

import type { UserContext } from "@wepaid/core/application/context";
import { createUseCases } from "@wepaid/core/application/use-cases";
import { FRIEND_LOOKUPS } from "@wepaid/core/application/use-cases/friends";
import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";
import { drizzleRepositories } from "@/infrastructure/repositories";

const app = createUseCases(drizzleRepositories);

const ctxFor = (id: string, name: string): UserContext => ({
  userId: id,
  user: { id, name, email: `${id}@demo.local` },
});

const alex = ctxFor("u-alex", "Alex");
const priya = ctxFor("u-priya", "Priya");
const rahul = ctxFor("u-rahul", "Rahul");
const mallory = ctxFor("u-mallory", "Mallory");

async function seedUsers() {
  for (const c of [alex, priya, rahul, mallory]) {
    await db.insert(schema.user).values({ id: c.userId, name: c.user.name, email: c.user.email }).onConflictDoNothing();
  }
}

/** Make two people accepted friends without going through the request flow twice. */
async function befriend(a: UserContext, b: UserContext) {
  await app.friends.requestFriend(a, { email: b.user.email });
  const incoming = await drizzleRepositories.friends.listIncomingRequests(b.userId);
  const req = incoming.find((r) => r.user.userId === a.userId)!;
  await app.friends.respondToRequest(b, req.friendshipId, true);
  return req.friendshipId;
}

const dinner = (participants: string[], paidBy: string, amount = "2400") => ({
  paidByUserId: paidBy,
  amount,
  currency: "INR",
  date: "2026-09-20",
  label: "Dinner",
  splitMode: "equal" as const,
  participants: participants.map((userId) => ({ userId })),
});

beforeAll(async () => {
  await runMigrations();
});

beforeEach(async () => {
  // Children before parents — the schema's restrict/cascade rules are real here.
  for (const t of [
    schema.sharedExpenseShares,
    schema.sharedExpenses,
    schema.settlements,
    schema.friendGroupMembers,
    schema.friendGroups,
    schema.friendships,
    schema.personalExpenses,
    schema.personalCategories,
    schema.personalProfiles,
    schema.expenses,
    schema.items,
    schema.members,
    schema.households,
    schema.user,
    schema.rateLimit,
  ]) {
    await db.delete(t);
  }
  await seedUsers();
});

describe("friend requests", () => {
  it("sends a request that shows up on both sides", async () => {
    expect(await app.friends.requestFriend(alex, { email: priya.user.email })).toEqual({ status: "sent" });
    expect(await drizzleRepositories.friends.listOutgoingRequests(alex.userId)).toHaveLength(1);
    // An incoming request shows who sent it.
    const incoming = await drizzleRepositories.friends.listIncomingRequests(priya.userId);
    expect(incoming[0].user.name).toBe("Alex");
    // Not friends until accepted.
    expect(await app.friends.listFriends(alex)).toEqual([]);
  });

  it("is case-insensitive about the email", async () => {
    await expect(app.friends.requestFriend(alex, { email: "U-PRIYA@demo.local" })).resolves.toEqual({ status: "sent" });
  });

  it("refuses an email with no account", async () => {
    await expect(app.friends.requestFriend(alex, { email: "ghost@nowhere.test" })).rejects.toMatchObject({ status: 400 });
  });

  it("refuses to befriend yourself", async () => {
    await expect(app.friends.requestFriend(alex, { email: alex.user.email })).rejects.toMatchObject({ status: 400 });
  });

  it("rejects a duplicate request", async () => {
    await app.friends.requestFriend(alex, { email: priya.user.email });
    await expect(app.friends.requestFriend(alex, { email: priya.user.email })).rejects.toMatchObject({ status: 409 });
  });

  it("treats a crossing request as an acceptance instead of a second row", async () => {
    await app.friends.requestFriend(alex, { email: priya.user.email });
    expect(await app.friends.requestFriend(priya, { email: alex.user.email })).toEqual({ status: "accepted" });
    expect(await app.friends.listFriends(alex)).toHaveLength(1);
    expect(await db.select().from(schema.friendships)).toHaveLength(1);
  });

  it("resolves requests that cross in flight instead of failing on the unique pair", async () => {
    const results = await Promise.all([
      app.friends.requestFriend(alex, { email: priya.user.email }),
      app.friends.requestFriend(priya, { email: alex.user.email }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["accepted", "sent"]);
    expect(await app.friends.listFriends(alex)).toHaveLength(1);
  });

  it("treats a request that lands between the check and the insert as theirs-first", async () => {
    await app.friends.requestFriend(priya, { email: alex.user.email });
    // Simulate the race: Alex's check sees no row, then Priya's row is already there when Alex inserts.
    const racing = createUseCases({
      ...drizzleRepositories,
      friends: { ...drizzleRepositories.friends, findFriendship: vi.fn().mockResolvedValueOnce(null).mockImplementation(drizzleRepositories.friends.findFriendship) },
    });
    expect(await racing.friends.requestFriend(alex, { email: priya.user.email })).toEqual({ status: "accepted" });
    expect(await app.friends.listFriends(priya)).toHaveLength(1);
  });

  it("lets the recipient accept, making both sides friends", async () => {
    await befriend(alex, priya);
    expect((await app.friends.listFriends(alex))[0].name).toBe("Priya");
    expect((await app.friends.listFriends(priya))[0].name).toBe("Alex");
  });

  it("stops the sender accepting their own request", async () => {
    await app.friends.requestFriend(alex, { email: priya.user.email });
    const [req] = await drizzleRepositories.friends.listOutgoingRequests(alex.userId);
    await expect(app.friends.respondToRequest(alex, req.friendshipId, true)).rejects.toMatchObject({ status: 403 });
  });

  it("declines a request by deleting it", async () => {
    await app.friends.requestFriend(alex, { email: priya.user.email });
    const [req] = await drizzleRepositories.friends.listIncomingRequests(priya.userId);
    await app.friends.respondToRequest(priya, req.friendshipId, false);
    expect(await drizzleRepositories.friends.listIncomingRequests(priya.userId)).toEqual([]);
    expect(await app.friends.listFriends(alex)).toEqual([]);
  });

  it("a sent request shows the email, not the other person's account name, until they accept", async () => {
    await app.friends.requestFriend(alex, { email: priya.user.email });

    const { outgoing } = await app.friends.overview(alex);
    expect(outgoing).toHaveLength(1);
    expect(outgoing[0].user).toMatchObject({ userId: priya.userId, name: priya.user.email, email: priya.user.email });
    expect(JSON.stringify(outgoing)).not.toContain("Priya");

    // The person who received it still sees who asked.
    const { incoming } = await app.friends.overview(priya);
    expect(incoming[0].user).toMatchObject({ userId: alex.userId, name: "Alex" });

    // Once accepted, the name is theirs to see.
    await app.friends.respondToRequest(priya, incoming[0].friendshipId, true);
    expect((await app.friends.listFriends(alex))[0].name).toBe("Priya");
  });

  it("after a decline, the sender can't ask again for 30 days, but the other person can ask them", async () => {
    await app.friends.requestFriend(alex, { email: priya.user.email });
    const [req] = await drizzleRepositories.friends.listIncomingRequests(priya.userId);
    await app.friends.respondToRequest(priya, req.friendshipId, false);

    await expect(app.friends.requestFriend(alex, { email: priya.user.email })).rejects.toMatchObject({ status: 429, code: "rate_limited" });
    expect(await drizzleRepositories.friends.listIncomingRequests(priya.userId)).toEqual([]);
    // Priya changing her mind is fine.
    expect(await app.friends.requestFriend(priya, { email: alex.user.email })).toEqual({ status: "sent" });
  });

  it("counts lookups by email, so nobody can check a list of addresses for accounts", async () => {
    for (let i = 0; i < FRIEND_LOOKUPS.max; i++) {
      await expect(app.friends.requestFriend(mallory, { email: `nobody-${i}@demo.local` })).rejects.toMatchObject({ status: 400 });
    }
    await expect(app.friends.requestFriend(mallory, { email: priya.user.email })).rejects.toMatchObject({ status: 429 });
    // Only Mallory is slowed down.
    expect(await app.friends.requestFriend(alex, { email: priya.user.email })).toEqual({ status: "sent" });
  });

  it("treats malformed arguments from a server action as bad input, not a crash", async () => {
    await app.friends.requestFriend(alex, { email: priya.user.email });
    const [req] = await drizzleRepositories.friends.listIncomingRequests(priya.userId);
    // A client can send anything to a server action: "no" is not `false`.
    await expect(app.friends.respondToRequest(priya, req.friendshipId, "no" as unknown as boolean)).rejects.toMatchObject({ status: 400 });
    expect(await app.friends.listFriends(priya)).toEqual([]);
    const junk = { id: 1 } as unknown as string;
    await expect(app.friends.removeFriend(priya, junk)).rejects.toMatchObject({ status: 404 });
    await expect(app.friends.getGroup(priya, junk)).rejects.toMatchObject({ status: 404 });
    await expect(app.friends.deleteExpense(priya, junk)).rejects.toMatchObject({ status: 404 });
    await expect(app.friends.deleteSettlement(priya, junk)).rejects.toMatchObject({ status: 404 });
    await expect(app.friends.friendLedger(priya, junk)).rejects.toMatchObject({ status: 404 });
  });

  it("hides other people's requests", async () => {
    await app.friends.requestFriend(alex, { email: priya.user.email });
    const [req] = await drizzleRepositories.friends.listIncomingRequests(priya.userId);
    await expect(app.friends.respondToRequest(mallory, req.friendshipId, true)).rejects.toMatchObject({ status: 404 });
  });
});

describe("participants", () => {
  it("offers accepted friends", async () => {
    await befriend(alex, priya);
    expect((await app.friends.listParticipants(alex)).map((p) => p.userId)).toEqual(["u-priya"]);
  });

  it("offers household members without a friend request", async () => {
    const { household } = await app.household.create(alex, { name: "Home", currency: "INR" });
    await app.household.join(priya, { code: household.inviteCode });
    const participants = await app.friends.listParticipants(alex);
    expect(participants).toHaveLength(1);
    expect(participants[0]).toMatchObject({ userId: "u-priya", viaHousehold: true });
  });

  it("does not offer strangers", async () => {
    expect(await app.friends.listParticipants(alex)).toEqual([]);
  });
});

describe("emails are shared by friending, not by sharing a bill", () => {
  it("shows a housemate's email only once they are also a friend", async () => {
    const { household } = await app.household.create(alex, { name: "Home", currency: "INR" });
    await app.household.join(priya, { code: household.inviteCode });
    expect((await app.friends.listParticipants(alex))[0]).toMatchObject({ userId: "u-priya", email: null });
    await befriend(alex, priya);
    expect((await app.friends.listParticipants(alex))[0]).toMatchObject({ userId: "u-priya", email: priya.user.email });
  });

  it("hides the emails of group members who are not your friends", async () => {
    await befriend(alex, priya);
    await befriend(alex, rahul);
    const g = await app.friends.createGroup(alex, { name: "Trip", emoji: "✈️", currency: "INR", memberIds: ["u-priya", "u-rahul"] });

    const emails = (members: { userId: string; email: string | null }[]) => Object.fromEntries(members.map((m) => [m.userId, m.email]));
    // Priya is friends with Alex but not with Rahul.
    const { group, balances } = await app.friends.getGroup(priya, g.id);
    expect(emails(group.members)).toEqual({ "u-alex": alex.user.email, "u-priya": null, "u-rahul": null });
    expect(emails(balances)).toEqual({ "u-alex": alex.user.email, "u-rahul": null });
    expect(emails((await app.friends.listGroups(priya))[0].members)["u-rahul"]).toBeNull();
    expect(emails((await app.friends.overview(priya)).groups[0].members)["u-rahul"]).toBeNull();
    // Alex is friends with both.
    expect(emails((await app.friends.getGroup(alex, g.id)).group.members)).toMatchObject({ "u-priya": priya.user.email, "u-rahul": rahul.user.email });
  });

  it("hides the email of someone you only share history with", async () => {
    await befriend(alex, priya);
    await befriend(alex, rahul);
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya", "u-rahul"], "u-rahul", "900"));
    expect((await app.friends.friendLedger(priya, "u-rahul")).friend.email).toBeNull();
    // They still appear on the overview, with a balance, looked up in one go — and without an email.
    const row = (await app.friends.overview(priya)).friends.find((f) => f.userId === "u-rahul");
    expect(row).toMatchObject({ name: "Rahul", email: null, friendshipId: null, balances: [{ currency: "INR", amountMinor: -30000 }] });
  });
});

describe("shared expenses", () => {
  beforeEach(async () => {
    await befriend(alex, priya);
    await befriend(alex, rahul);
  });

  it("splits equally and records who owes the payer", async () => {
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya", "u-rahul"], "u-alex"));
    const { totals, byUser } = await app.friends.balances(alex);
    expect(byUser["u-priya"]).toEqual({ INR: 80000 });
    expect(byUser["u-rahul"]).toEqual({ INR: 80000 });
    expect(totals).toEqual([{ currency: "INR", owed: 160000, owe: 0, net: 160000 }]);
  });

  it("is mirrored for the other person", async () => {
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    const { totals } = await app.friends.balances(priya);
    expect(totals).toEqual([{ currency: "INR", owed: 0, owe: 120000, net: -120000 }]);
  });

  it("never loses a paisa on an uneven split", async () => {
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "1000"));
    const [expense] = await app.friends.listExpenses(alex);
    expect(expense.shares.reduce((s, x) => s + x.shareMinor, 0)).toBe(100000);
    expect(expense.shares.map((s) => s.shareMinor).sort((a, b) => b - a)).toEqual([33334, 33333, 33333]);
  });

  it("accepts exact shares that add up", async () => {
    await app.friends.createExpense(alex, {
      ...dinner(["u-alex", "u-priya"], "u-alex"),
      splitMode: "exact",
      participants: [
        { userId: "u-alex", amount: "1000" },
        { userId: "u-priya", amount: "1400" },
      ],
    });
    const { byUser } = await app.friends.balances(alex);
    expect(byUser["u-priya"]).toEqual({ INR: 140000 });
  });

  it("rejects exact shares that do not add up to the total", async () => {
    await expect(
      app.friends.createExpense(alex, {
        ...dinner(["u-alex", "u-priya"], "u-alex"),
        splitMode: "exact",
        participants: [
          { userId: "u-alex", amount: "1000" },
          { userId: "u-priya", amount: "1000" },
        ],
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("refuses to put a stranger on an expense", async () => {
    await expect(app.friends.createExpense(alex, dinner(["u-alex", "u-mallory"], "u-alex"))).rejects.toMatchObject({ status: 400 });
  });

  it("refuses an expense the creator is not on", async () => {
    await expect(app.friends.createExpense(alex, dinner(["u-priya", "u-rahul"], "u-priya"))).rejects.toMatchObject({ status: 400 });
  });

  it("rejects the same person twice", async () => {
    await expect(app.friends.createExpense(alex, dinner(["u-alex", "u-priya", "u-priya"], "u-alex"))).rejects.toMatchObject({ status: 400 });
  });

  it("shows the expense to participants and hides it from everyone else", async () => {
    const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    await expect(app.friends.getExpense(priya, e.id)).resolves.toMatchObject({ id: e.id });
    await expect(app.friends.getExpense(rahul, e.id)).rejects.toMatchObject({ status: 404 });
    expect(await app.friends.listExpenses(rahul)).toEqual([]);
  });

  it("lets a participant correct it, and re-splits", async () => {
    const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    await app.friends.updateExpense(priya, e.id, { ...dinner(["u-alex", "u-priya"], "u-alex", "3000"), label: "Dinner + dessert" });
    const { byUser } = await app.friends.balances(alex);
    expect(byUser["u-priya"]).toEqual({ INR: 150000 });
  });

  it("stops you editing yourself off an expense", async () => {
    const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    await expect(app.friends.updateExpense(alex, e.id, dinner(["u-priya", "u-rahul"], "u-priya"))).rejects.toMatchObject({ status: 400 });
  });

  it("deletes an expense and the balance goes with it", async () => {
    const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    await app.friends.deleteExpense(alex, e.id);
    expect((await app.friends.balances(alex)).totals).toEqual([]);
    expect(await db.select().from(schema.sharedExpenseShares)).toEqual([]);
  });

  it("will not let a non-participant delete it", async () => {
    const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    await expect(app.friends.deleteExpense(rahul, e.id)).rejects.toMatchObject({ status: 404 });
  });

  it("treats % and _ in a search as the characters themselves", async () => {
    await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya"], "u-alex"), label: "50% off pizza" });
    await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya"], "u-alex"), label: "500 rupee cab" });
    await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya"], "u-alex"), label: "snake_case club" });
    expect((await app.friends.listExpenses(alex, { q: "50%" })).map((e) => e.label)).toEqual(["50% off pizza"]);
    expect((await app.friends.listExpenses(alex, { q: "e_c" })).map((e) => e.label)).toEqual(["snake_case club"]);
    expect(await app.friends.listExpenses(alex, { q: "%" })).toHaveLength(1);
  });

  it("rejects an impossible month instead of returning nonsense", async () => {
    await expect(app.friends.listExpenses(alex, { month: "2026-13" })).rejects.toMatchObject({ status: 400 });
    await expect(app.friends.listExpenses(alex, { month: "garbage" })).rejects.toMatchObject({ status: 400 });
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    expect(await app.friends.listExpenses(alex, { month: "2026-09" })).toHaveLength(1);
  });

  it("gives you your own colour — your household one when you have it", async () => {
    const plain = await app.friends.self(alex);
    expect(plain).toMatchObject({ userId: "u-alex", name: "Alex" });
    expect(plain.color).toMatch(/^#[0-9a-f]{6}$/i);
    await app.household.create(alex, { name: "Home", currency: "INR" });
    const member = await app.household.membershipOf(alex);
    expect((await app.friends.self(alex)).color).toBe(member!.member.color);
  });

  it("refuses a payer who is not on the expense", async () => {
    await expect(app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-rahul"))).rejects.toMatchObject({ status: 400 });
  });

  describe("editing keeps everyone already on it", () => {
    // Priya and Rahul are both Alex's friends, but not each other's.
    it("lets a participant fix a typo on an expense with someone they are not friends with", async () => {
      const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "3000"));
      await app.friends.updateExpense(priya, e.id, { ...dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "3000"), label: "Dinnr → Dinner" });
      const after = await app.friends.getExpense(alex, e.id);
      expect(after.shares.map((s) => s.userId).sort()).toEqual(["u-alex", "u-priya", "u-rahul"]);
      expect((await app.friends.balances(alex)).byUser).toEqual({ "u-priya": { INR: 100000 }, "u-rahul": { INR: 100000 } });
    });

    it("keeps a payer the editor is not friends with, so no debt flips", async () => {
      const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya", "u-rahul"], "u-rahul", "3000"));
      await app.friends.updateExpense(priya, e.id, { ...dinner(["u-alex", "u-priya", "u-rahul"], "u-rahul", "3000"), label: "Dinner" });
      expect((await app.friends.getExpense(priya, e.id)).paidByUserId).toBe("u-rahul");
      expect((await app.friends.balances(rahul)).byUser).toEqual({ "u-alex": { INR: 100000 }, "u-priya": { INR: 100000 } });
    });

    it("does not let a participant who owes take the payer (or anyone else) off it", async () => {
      const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "3000"));
      await expect(app.friends.updateExpense(priya, e.id, dinner(["u-priya", "u-rahul"], "u-priya", "3000"))).rejects.toMatchObject({ status: 403 });
      await expect(app.friends.updateExpense(priya, e.id, dinner(["u-alex", "u-priya"], "u-alex", "3000"))).rejects.toMatchObject({ status: 403 });
      expect((await app.friends.getExpense(alex, e.id)).shares.map((s) => s.userId).sort()).toEqual(["u-alex", "u-priya", "u-rahul"]);
      expect((await app.friends.balances(alex)).byUser).toEqual({ "u-priya": { INR: 100000 }, "u-rahul": { INR: 100000 } });
    });

    it("does not let a participant say someone else paid", async () => {
      const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "3000"));
      await expect(app.friends.updateExpense(priya, e.id, dinner(["u-alex", "u-priya", "u-rahul"], "u-priya", "3000"))).rejects.toMatchObject({ status: 403 });
      expect((await app.friends.getExpense(alex, e.id)).paidByUserId).toBe("u-alex");
    });

    it("lets whoever paid take someone off, and hand the payment to someone who may share with everyone on it", async () => {
      const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "3000"));
      // Priya is not friends with Rahul, so she cannot become the person Rahul owes.
      await expect(app.friends.updateExpense(alex, e.id, dinner(["u-alex", "u-priya", "u-rahul"], "u-priya", "3000"))).rejects.toMatchObject({ status: 400 });
      await app.friends.updateExpense(alex, e.id, dinner(["u-alex", "u-priya"], "u-alex", "2000"));
      expect((await app.friends.balances(alex)).byUser).toEqual({ "u-priya": { INR: 100000 } });
      await app.friends.updateExpense(alex, e.id, dinner(["u-alex", "u-priya"], "u-priya", "2000"));
      expect((await app.friends.balances(alex)).byUser).toEqual({ "u-priya": { INR: -100000 } });
    });

    it("still needs consent for anyone newly added", async () => {
      const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "3000"));
      await expect(
        app.friends.updateExpense(priya, e.id, dinner(["u-alex", "u-priya", "u-rahul", "u-mallory"], "u-alex", "3000")),
      ).rejects.toMatchObject({ status: 400 });
    });
  });

  describe("editing follows the same rules as creating", () => {
    it("refuses a payer who is not on the expense, so both sides always agree", async () => {
      const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
      await expect(app.friends.updateExpense(alex, e.id, dinner(["u-alex", "u-priya"], "u-rahul"))).rejects.toMatchObject({ status: 400 });
      expect((await app.friends.balances(priya)).byUser).toEqual({ "u-alex": { INR: -120000 } });
    });

    it("404s a group the editor is not in, and never reveals its name", async () => {
      await befriend(rahul, mallory);
      const theirs = await app.friends.createGroup(rahul, { name: "Rahul private", emoji: "🏠", currency: "INR", memberIds: ["u-mallory"] });
      const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
      await expect(app.friends.updateExpense(alex, e.id, { ...dinner(["u-alex", "u-priya"], "u-alex"), groupId: theirs.id })).rejects.toMatchObject({
        status: 404,
      });
      expect((await app.friends.getExpense(alex, e.id)).group).toBeNull();
      // …and the group can still be deleted by its owner.
      await app.friends.deleteGroup(rahul, theirs.id);
    });

    it("404s an unknown group id instead of failing with a 500", async () => {
      const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
      await expect(
        app.friends.updateExpense(alex, e.id, { ...dinner(["u-alex", "u-priya"], "u-alex"), groupId: "does-not-exist" }),
      ).rejects.toMatchObject({ status: 404 });
      await expect(app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya"], "u-alex"), groupId: "nope" })).rejects.toMatchObject({
        status: 404,
      });
    });

    it("refuses to move an expense into a group that someone on it is not in", async () => {
      const g = await app.friends.createGroup(alex, { name: "Flat", emoji: "🏠", currency: "INR", memberIds: ["u-priya"] });
      const e = await app.friends.createExpense(alex, dinner(["u-alex", "u-rahul"], "u-alex"));
      await expect(app.friends.updateExpense(alex, e.id, { ...dinner(["u-alex", "u-rahul"], "u-alex"), groupId: g.id })).rejects.toMatchObject({
        status: 400,
      });
    });

    it("lets a group expense keep someone who has since left the group", async () => {
      const g = await app.friends.createGroup(alex, { name: "Trip", emoji: "✈️", currency: "INR", memberIds: ["u-priya", "u-rahul"] });
      const e = await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "3000"), groupId: g.id });
      await app.friends.settle(rahul, { otherUserId: "u-alex", direction: "iPaidThem", amount: "1000", currency: "INR", date: "2026-09-21", groupId: g.id });
      await app.friends.updateGroup(alex, g.id, { name: "Trip", emoji: "✈️", currency: "INR", memberIds: ["u-priya"] });

      await app.friends.updateExpense(priya, e.id, { ...dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "3000"), groupId: g.id, label: "Hotel" });
      expect((await app.friends.getExpense(alex, e.id)).shares).toHaveLength(3);
    });
  });
});

describe("writes are all-or-nothing", () => {
  const row = {
    groupId: null,
    paidByUserId: "u-alex",
    amountMinor: 20000,
    currency: "INR",
    date: "2026-09-20",
    label: null,
    note: null,
    splitMode: "equal" as const,
    createdByUserId: "u-alex",
  };

  it("never leaves an expense without its shares", async () => {
    // The second share row breaks the unique (expense, user) index, so the whole write must roll back.
    await expect(
      drizzleRepositories.friends.createExpense(row, [
        { userId: "u-alex", shareMinor: 10000 },
        { userId: "u-alex", shareMinor: 10000 },
      ]),
    ).rejects.toThrow();
    expect(await db.select().from(schema.sharedExpenses)).toEqual([]);
  });

  it("never leaves a new total with the old shares", async () => {
    const e = await drizzleRepositories.friends.createExpense(row, [
      { userId: "u-alex", shareMinor: 10000 },
      { userId: "u-priya", shareMinor: 10000 },
    ]);
    await expect(
      drizzleRepositories.friends.updateExpense(e.id, { amountMinor: 90000 }, [
        { userId: "u-alex", shareMinor: 45000 },
        { userId: "u-alex", shareMinor: 45000 },
      ]),
    ).rejects.toThrow();
    const after = await drizzleRepositories.friends.findExpense(e.id);
    expect(after?.amountMinor).toBe(20000);
    expect(after?.shares.reduce((sum, s) => sum + s.shareMinor, 0)).toBe(20000);
  });
});

describe("containment: household totals never see shared expenses", () => {
  it("keeps a dinner between two housemates out of the household ledger", async () => {
    const { household } = await app.household.create(alex, { name: "Home", currency: "INR" });
    const alexMember = await app.household.membershipOf(alex);
    await app.household.join(priya, { code: household.inviteCode });

    const item = await app.items.create(alexMember!, { name: "Kitchen", category: "space", emoji: "🍳" });
    await app.expenses.create(alexMember!, {
      itemId: item.id,
      paidByMemberId: alexMember!.member.id,
      amount: "1000",
      date: "2026-09-10",
    });

    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));

    // The household total is the grocery run only — the dinner is invisible to it.
    const householdTotal = await app.expenses.aggregate(alexMember!, {});
    expect(householdTotal).toEqual({ total: 100000, count: 1 });
    // …while the dinner is very much on the friends ledger.
    expect((await app.friends.balances(alex)).byUser["u-priya"]).toEqual({ INR: 120000 });
  });
});

describe("settling up", () => {
  beforeEach(async () => {
    await befriend(alex, priya);
  });

  it("clears a balance exactly", async () => {
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    await app.friends.settle(alex, {
      otherUserId: "u-priya",
      direction: "theyPaidMe",
      amount: "1200",
      currency: "INR",
      date: "2026-09-21",
    });
    expect((await app.friends.balances(alex)).totals).toEqual([]);
  });

  it("leaves the remainder after a part payment", async () => {
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    await app.friends.settle(priya, {
      otherUserId: "u-alex",
      direction: "iPaidThem",
      amount: "500",
      currency: "INR",
      date: "2026-09-21",
    });
    expect((await app.friends.balances(alex)).byUser["u-priya"]).toEqual({ INR: 70000 });
  });

  it("refuses to settle with a stranger", async () => {
    await expect(
      app.friends.settle(alex, { otherUserId: "u-mallory", direction: "iPaidThem", amount: "100", currency: "INR", date: "2026-09-21" }),
    ).rejects.toMatchObject({ status: 400 });
  });

  describe("tagged to a group", () => {
    const pay = (groupId: string, amount = "100") => ({
      otherUserId: "u-alex",
      direction: "iPaidThem" as const,
      amount,
      currency: "INR",
      date: "2026-09-21",
      groupId,
    });

    it("counts inside a group both people are in", async () => {
      const g = await app.friends.createGroup(alex, { name: "Flat", emoji: "🏠", currency: "INR", memberIds: ["u-priya"] });
      await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya"], "u-alex"), groupId: g.id });
      await app.friends.settle(priya, pay(g.id, "1200"));
      expect((await app.friends.getGroup(alex, g.id)).totals).toEqual([]);
    });

    it("404s a group the payer is not in, and leaves that group deletable", async () => {
      await befriend(rahul, mallory);
      const theirs = await app.friends.createGroup(rahul, { name: "Private", emoji: "🏠", currency: "INR", memberIds: ["u-mallory"] });
      await expect(app.friends.settle(priya, pay(theirs.id))).rejects.toMatchObject({ status: 404 });
      await app.friends.deleteGroup(rahul, theirs.id);
    });

    it("404s an unknown group id instead of failing with a 500", async () => {
      await expect(app.friends.settle(priya, pay("nope-nope"))).rejects.toMatchObject({ status: 404 });
    });

    it("refuses a group the other person is not in", async () => {
      await befriend(priya, rahul);
      const g = await app.friends.createGroup(priya, { name: "Just us", emoji: "🎬", currency: "INR", memberIds: ["u-rahul"] });
      await expect(app.friends.settle(priya, pay(g.id))).rejects.toMatchObject({ status: 400 });
    });
  });

  it("can be undone", async () => {
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    const s = await app.friends.settle(alex, {
      otherUserId: "u-priya",
      direction: "theyPaidMe",
      amount: "1200",
      currency: "INR",
      date: "2026-09-21",
    });
    await app.friends.deleteSettlement(alex, s.id);
    expect((await app.friends.balances(alex)).byUser["u-priya"]).toEqual({ INR: 120000 });
  });
});

describe("anyone you share history with can be seen and settled", () => {
  const settleWith = (otherUserId: string, amount: string) => ({
    otherUserId,
    direction: "iPaidThem" as const,
    amount,
    currency: "INR",
    date: "2026-09-21",
  });

  it("works between two non-friends a mutual friend put on the same expense", async () => {
    await befriend(alex, priya);
    await befriend(alex, rahul);
    // Rahul paid ₹900 for the three of them; Priya and Rahul are not friends.
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya", "u-rahul"], "u-rahul", "900"));

    const ledger = await app.friends.friendLedger(priya, "u-rahul");
    expect(ledger.balances).toEqual([{ currency: "INR", amountMinor: -30000 }]);
    expect(ledger.canShare).toBe(false);
    expect(ledger.expenses).toHaveLength(1);

    await app.friends.settle(priya, settleWith("u-rahul", "300"));
    expect((await app.friends.balances(rahul)).byUser["u-priya"]).toBeUndefined();
    // …but a *new* expense between them still needs them to be friends.
    await expect(app.friends.createExpense(priya, dinner(["u-priya", "u-rahul"], "u-priya"))).rejects.toMatchObject({ status: 400 });
  });

  it("works with a housemate who has since moved out", async () => {
    const { household } = await app.household.create(alex, { name: "Home", currency: "INR" });
    await app.household.join(priya, { code: household.inviteCode });
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex", "1000"));
    await app.household.leave((await app.household.membershipOf(priya))!);

    expect((await app.friends.friendLedger(alex, "u-priya")).balances).toEqual([{ currency: "INR", amountMinor: 50000 }]);
    await app.friends.settle(priya, settleWith("u-alex", "500"));
    expect((await app.friends.balances(alex)).totals).toEqual([]);
  });

  it("works with a friend you have removed", async () => {
    const friendshipId = await befriend(alex, priya);
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex", "1000"));
    await app.friends.settle(priya, settleWith("u-alex", "500"));
    await app.friends.removeFriend(alex, friendshipId);
    // The history is still there to look at.
    expect((await app.friends.friendLedger(alex, "u-priya")).settlements).toHaveLength(1);
  });

  it("still hides people you have never shared anything with", async () => {
    await expect(app.friends.friendLedger(alex, "u-mallory")).rejects.toMatchObject({ status: 404 });
    await expect(app.friends.friendLedger(alex, "no-such-user")).rejects.toMatchObject({ status: 404 });
    await expect(app.friends.settle(alex, settleWith("u-mallory", "1"))).rejects.toMatchObject({ status: 400 });
    await expect(app.friends.settle(alex, settleWith("no-such-user", "1"))).rejects.toMatchObject({ status: 400 });
  });
});

describe("long histories page, balances do not", () => {
  const day = (n: number) => `2026-09-${String(n).padStart(2, "0")}`;

  beforeEach(async () => {
    await befriend(alex, priya);
    // Five ₹100 dinners Alex paid for both of them, and three ₹10 repayments.
    for (let i = 1; i <= 5; i++) await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya"], "u-alex", "100"), date: day(i) });
    for (let i = 1; i <= 3; i++) {
      await app.friends.settle(priya, { otherUserId: "u-alex", direction: "iPaidThem", amount: "10", currency: "INR", date: day(10 + i) });
    }
  });

  it("returns one page of the ledger with hasMore, and the balance over everything", async () => {
    const first = await app.friends.friendLedger(alex, "u-priya", { limit: 2 });
    expect(first.expenses.map((e) => e.date)).toEqual([day(5), day(4)]);
    expect(first.settlements.map((s) => s.date)).toEqual([day(13), day(12)]);
    expect(first).toMatchObject({ hasMore: true, hasMoreExpenses: true, hasMoreSettlements: true });
    // 5 × ₹50 − 3 × ₹10, whatever page is showing.
    expect(first.balances).toEqual([{ currency: "INR", amountMinor: 22000 }]);

    const second = await app.friends.friendLedger(alex, "u-priya", { limit: 2, offset: 2 });
    expect(second.expenses.map((e) => e.date)).toEqual([day(3), day(2)]);
    expect(second.settlements.map((s) => s.date)).toEqual([day(11)]);
    expect(second).toMatchObject({ hasMore: true, hasMoreExpenses: true, hasMoreSettlements: false });

    const last = await app.friends.friendLedger(alex, "u-priya", { limit: 2, offset: 4 });
    expect(last.expenses).toHaveLength(1);
    expect(last.hasMore).toBe(false);
  });

  it("pages a group the same way", async () => {
    const g = await app.friends.createGroup(alex, { name: "Flat", emoji: "🏠", currency: "INR", memberIds: ["u-priya"] });
    for (let i = 1; i <= 3; i++) {
      await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya"], "u-alex", "100"), date: day(20 + i), groupId: g.id });
    }
    const view = await app.friends.getGroup(alex, g.id, { limit: 2 });
    expect(view.expenses).toHaveLength(2);
    expect(view.hasMore).toBe(true);
    expect(view.totals).toEqual([{ currency: "INR", owed: 15000, owe: 0, net: 15000 }]);
    expect((await app.friends.getGroup(alex, g.id, { limit: 2, offset: 2 })).hasMore).toBe(false);
  });

  it("can reach every settlement, so any of them can be undone", async () => {
    const all = await app.friends.listSettlements(alex, { withUserId: "u-priya", limit: 10 });
    expect(all).toHaveLength(3);
    expect(await app.friends.listSettlements(alex, { limit: 1, offset: 2 })).toHaveLength(1);
    expect(await app.friends.listSettlements(rahul)).toEqual([]);
  });
});

describe("removing a friend", () => {
  it("is blocked while money is outstanding", async () => {
    const friendshipId = await befriend(alex, priya);
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    await expect(app.friends.removeFriend(alex, friendshipId)).rejects.toMatchObject({ status: 409 });
  });

  it("is allowed once square", async () => {
    const friendshipId = await befriend(alex, priya);
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));
    await app.friends.settle(alex, {
      otherUserId: "u-priya",
      direction: "theyPaidMe",
      amount: "1200",
      currency: "INR",
      date: "2026-09-21",
    });
    await app.friends.removeFriend(alex, friendshipId);
    expect(await app.friends.listFriends(alex)).toEqual([]);
  });
});

describe("currencies are kept apart", () => {
  let friendshipId: string;
  beforeEach(async () => {
    friendshipId = await befriend(alex, priya);
    // Alex paid ₹100 for both; Priya paid $100 for both.
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex", "100"));
    await app.friends.createExpense(priya, { ...dinner(["u-alex", "u-priya"], "u-priya", "100"), currency: "USD" });
  });

  it("never lets ₹ and $ cancel to 'settled'", async () => {
    const { byUser, totals } = await app.friends.balances(alex);
    expect(byUser["u-priya"]).toEqual({ INR: 5000, USD: -5000 });
    expect(totals).toEqual([
      { currency: "INR", owed: 5000, owe: 0, net: 5000 },
      { currency: "USD", owed: 0, owe: 5000, net: -5000 },
    ]);
    // …and the other side is the exact mirror.
    expect((await app.friends.balances(priya)).byUser["u-alex"]).toEqual({ INR: -5000, USD: 5000 });
  });

  it("shows one line per currency on the overview and the ledger", async () => {
    const o = await app.friends.overview(alex);
    expect(o.friends[0].balances).toEqual([
      { currency: "INR", amountMinor: 5000 },
      { currency: "USD", amountMinor: -5000 },
    ]);
    const ledger = await app.friends.friendLedger(alex, "u-priya");
    expect(ledger.balances).toEqual(o.friends[0].balances);
    expect(ledger.currency).toBe("INR");
  });

  it("lets a settlement pay down only its own currency", async () => {
    await app.friends.settle(priya, { otherUserId: "u-alex", direction: "iPaidThem", amount: "5", currency: "JPY", date: "2026-09-21" });
    // ¥5 is not ₹5: the rupee debt is untouched and a separate yen balance appears.
    expect((await app.friends.balances(alex)).byUser["u-priya"]).toEqual({ INR: 5000, JPY: -5, USD: -5000 });

    await app.friends.settle(priya, { otherUserId: "u-alex", direction: "iPaidThem", amount: "50", currency: "INR", date: "2026-09-21" });
    expect((await app.friends.balances(alex)).byUser["u-priya"]).toEqual({ JPY: -5, USD: -5000 });
  });

  it("will not remove a friend while any currency is outstanding", async () => {
    await app.friends.settle(priya, { otherUserId: "u-alex", direction: "iPaidThem", amount: "50", currency: "INR", date: "2026-09-21" });
    // The rupees are square, but Alex still owes $50.
    await expect(app.friends.removeFriend(alex, friendshipId)).rejects.toMatchObject({ status: 409 });

    await app.friends.settle(alex, { otherUserId: "u-priya", direction: "iPaidThem", amount: "50", currency: "USD", date: "2026-09-21" });
    await app.friends.removeFriend(alex, friendshipId);
    expect(await app.friends.listFriends(alex)).toEqual([]);
  });

  it("keeps a group's rupee expense in rupees even when the group is in dollars", async () => {
    const g = await app.friends.createGroup(alex, { name: "NYC", emoji: "✈️", currency: "USD", memberIds: ["u-priya"] });
    await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya"], "u-alex", "1000"), groupId: g.id });
    const view = await app.friends.getGroup(alex, g.id);
    expect(view.totals).toEqual([{ currency: "INR", owed: 50000, owe: 0, net: 50000 }]);
    expect(view.balances[0].balances).toEqual([{ currency: "INR", amountMinor: 50000 }]);
    const o = await app.friends.overview(alex);
    expect(o.groups[0].balances).toEqual([{ currency: "INR", amountMinor: 50000 }]);
  });
});

describe("groups", () => {
  beforeEach(async () => {
    await befriend(alex, priya);
    await befriend(alex, rahul);
  });

  const goa = { name: "Goa trip", emoji: "🏖️", currency: "INR", memberIds: ["u-priya", "u-rahul"] };

  it("creates a group that includes the creator", async () => {
    const g = await app.friends.createGroup(alex, goa);
    const { group } = await app.friends.getGroup(alex, g.id);
    expect(group.members.map((m) => m.userId).sort()).toEqual(["u-alex", "u-priya", "u-rahul"]);
  });

  it("refuses to add a stranger", async () => {
    await expect(app.friends.createGroup(alex, { ...goa, memberIds: ["u-mallory"] })).rejects.toMatchObject({ status: 400 });
  });

  it("hides a group from non-members", async () => {
    const g = await app.friends.createGroup(alex, goa);
    await expect(app.friends.getGroup(mallory, g.id)).rejects.toMatchObject({ status: 404 });
    expect(await app.friends.listGroups(mallory)).toEqual([]);
  });

  it("scopes balances to the group", async () => {
    const g = await app.friends.createGroup(alex, goa);
    await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "3000"), groupId: g.id });
    // An ad-hoc expense outside the group must not show up in the group's balances.
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex", "1000"));

    const view = await app.friends.getGroup(alex, g.id);
    expect(view.totals).toEqual([{ currency: "INR", owed: 200000, owe: 0, net: 200000 }]);
    expect(view.balances.find((b) => b.userId === "u-priya")!.balances).toEqual([{ currency: "INR", amountMinor: 100000 }]);
    // Overall, Priya owes the group share plus half the ad-hoc dinner.
    expect((await app.friends.balances(alex)).byUser["u-priya"]).toEqual({ INR: 150000 });
  });

  it("keeps group expenses to group members", async () => {
    const g = await app.friends.createGroup(alex, { ...goa, memberIds: ["u-priya"] });
    await expect(
      app.friends.createExpense(alex, { ...dinner(["u-alex", "u-rahul"], "u-alex"), groupId: g.id }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("will not drop a member who is still owed money", async () => {
    const g = await app.friends.createGroup(alex, goa);
    await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "3000"), groupId: g.id });
    await expect(app.friends.updateGroup(alex, g.id, { ...goa, memberIds: ["u-priya"] })).rejects.toMatchObject({ status: 409 });
  });

  it("will not drop a member who still owes someone else in the group", async () => {
    const g = await app.friends.createGroup(alex, goa);
    // Rahul paid ₹900 for all three; Alex pays his ₹300 back, Priya does not.
    await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya", "u-rahul"], "u-rahul", "900"), groupId: g.id });
    await app.friends.settle(alex, { otherUserId: "u-rahul", direction: "iPaidThem", amount: "300", currency: "INR", date: "2026-09-21", groupId: g.id });

    // Alex is square with Rahul, but Priya is not — so Rahul cannot be dropped, nor can Priya.
    await expect(app.friends.updateGroup(alex, g.id, { ...goa, memberIds: ["u-priya"] })).rejects.toMatchObject({ status: 409 });
    await expect(app.friends.updateGroup(alex, g.id, { ...goa, memberIds: ["u-rahul"] })).rejects.toMatchObject({ status: 409 });

    await app.friends.settle(priya, { otherUserId: "u-rahul", direction: "iPaidThem", amount: "300", currency: "INR", date: "2026-09-21", groupId: g.id });
    await app.friends.updateGroup(alex, g.id, { ...goa, memberIds: ["u-priya"] });
    expect((await app.friends.getGroup(alex, g.id)).group.members.map((m) => m.userId).sort()).toEqual(["u-alex", "u-priya"]);
  });

  it("lets a member rename the group without being friends with everyone in it", async () => {
    const g = await app.friends.createGroup(alex, goa);
    // Priya is not Rahul's friend, but Rahul is already in the group.
    await app.friends.updateGroup(priya, g.id, { ...goa, name: "Goa 2026", memberIds: ["u-alex", "u-rahul"] });
    const { group } = await app.friends.getGroup(alex, g.id);
    expect(group.name).toBe("Goa 2026");
    expect(group.members).toHaveLength(3);
    // Adding someone new still needs consent.
    await expect(app.friends.updateGroup(priya, g.id, { ...goa, memberIds: ["u-alex", "u-rahul", "u-mallory"] })).rejects.toMatchObject({
      status: 400,
    });
  });

  it("refuses to delete a group that has history", async () => {
    const g = await app.friends.createGroup(alex, goa);
    await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya", "u-rahul"], "u-alex"), groupId: g.id });
    await expect(app.friends.deleteGroup(alex, g.id)).rejects.toMatchObject({ status: 409 });
  });

  it("deletes an empty group", async () => {
    const g = await app.friends.createGroup(alex, goa);
    await app.friends.deleteGroup(alex, g.id);
    expect(await app.friends.listGroups(alex)).toEqual([]);
  });
});

describe("overview", () => {
  it("summarises balances, requests and groups in one call", async () => {
    await befriend(alex, priya);
    await app.friends.requestFriend(rahul, { email: alex.user.email });
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));

    const o = await app.friends.overview(alex);
    expect(o.totals).toEqual([{ currency: "INR", owed: 120000, owe: 0, net: 120000 }]);
    expect(o.friends[0]).toMatchObject({ name: "Priya", balances: [{ currency: "INR", amountMinor: 120000 }] });
    expect(o.incoming[0].user.name).toBe("Rahul");
    expect(o.currency).toBe("INR");
  });

  it("lists a housemate you owe, even with no friendship", async () => {
    const { household } = await app.household.create(alex, { name: "Home", currency: "INR" });
    await app.household.join(priya, { code: household.inviteCode });
    await app.friends.createExpense(alex, dinner(["u-alex", "u-priya"], "u-alex"));

    const o = await app.friends.overview(alex);
    // The total and the list have to agree — a balance with nobody to attach it to is a bug.
    expect(o.totals[0]).toMatchObject({ currency: "INR", owed: 120000 });
    expect(o.friends).toHaveLength(1);
    expect(o.friends[0]).toMatchObject({
      name: "Priya",
      balances: [{ currency: "INR", amountMinor: 120000 }],
      viaHousehold: true,
      friendshipId: null,
    });
  });

  it("leaves out housemates you have never shared anything with", async () => {
    const { household } = await app.household.create(alex, { name: "Home", currency: "INR" });
    await app.household.join(priya, { code: household.inviteCode });
    expect((await app.friends.overview(alex)).friends).toEqual([]);
  });
});

describe("money paid outside a group counts in the group too", () => {
  it("a payment on a person's page pays their group debt down, so the group never asks for it again", async () => {
    await befriend(alex, priya);
    await befriend(alex, rahul);
    const g = await app.friends.createGroup(alex, { name: "Goa", emoji: "🏖️", currency: "INR", memberIds: ["u-priya", "u-rahul"] });
    await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya", "u-rahul"], "u-alex", "2400"), groupId: g.id });
    // Priya owes Alex ₹800 in the group, then pays ₹300 on Alex's page (no group).
    await app.friends.settle(priya, { otherUserId: "u-alex", direction: "iPaidThem", amount: "300", currency: "INR", date: "2026-09-21" });

    const priyaGroup = await app.friends.getGroup(priya, g.id);
    expect(priyaGroup.balances.find((m) => m.userId === "u-alex")?.balances).toEqual([{ currency: "INR", amountMinor: -50000 }]);
    const alexOverview = await app.friends.overview(alex);
    expect(alexOverview.groups.find((x) => x.id === g.id)?.balances).toEqual([{ currency: "INR", amountMinor: 50000 + 80000 }]);
    expect(alexOverview.totals).toEqual([{ currency: "INR", owed: 130000, owe: 0, net: 130000 }]);

    // Paid in full outside the group: the group shows Priya square, Rahul still owing.
    await app.friends.settle(priya, { otherUserId: "u-alex", direction: "iPaidThem", amount: "500", currency: "INR", date: "2026-09-22" });
    const after = await app.friends.getGroup(alex, g.id);
    expect(after.balances.find((m) => m.userId === "u-priya")?.balances).toEqual([]);
    expect(after.balances.find((m) => m.userId === "u-rahul")?.balances).toEqual([{ currency: "INR", amountMinor: 80000 }]);
  });
});

describe("settling with someone you can't share with only pays down what is owed", () => {
  it("lets a group co-member who isn't a friend settle a real debt, but not invent one", async () => {
    await befriend(alex, priya);
    await befriend(alex, rahul);
    // Priya and Rahul are not friends; they share a group through Alex.
    const g = await app.friends.createGroup(alex, { name: "Trip", emoji: "✈️", currency: "INR", memberIds: ["u-priya", "u-rahul"] });
    await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya", "u-rahul"], "u-rahul", "3000"), groupId: g.id }); // Priya owes Rahul ₹1,000
    const settle = (who: UserContext, other: string, direction: "iPaidThem" | "theyPaidMe", amount: string, currency = "INR") =>
      app.friends.settle(who, { otherUserId: other, direction, amount, currency, date: "2026-09-21" });

    // Inventing a debt: Rahul "pays" Priya, or Priya says Rahul paid her. Refused.
    await expect(settle(rahul, "u-priya", "iPaidThem", "5000")).rejects.toMatchObject({ status: 400 });
    await expect(settle(priya, "u-rahul", "theyPaidMe", "500")).rejects.toMatchObject({ status: 400 });
    // Another currency, or more than is owed. Refused.
    await expect(settle(priya, "u-rahul", "iPaidThem", "100", "USD")).rejects.toMatchObject({ status: 400 });
    await expect(settle(priya, "u-rahul", "iPaidThem", "1500")).rejects.toMatchObject({ status: 400 });
    // Paying down what is really owed works, in parts.
    await settle(priya, "u-rahul", "iPaidThem", "600");
    await settle(rahul, "u-priya", "theyPaidMe", "400");
    expect((await app.friends.balances(priya)).byUser["u-rahul"]).toBeUndefined();
  });

  it("still lets friends overpay (the form warns), as before", async () => {
    await befriend(alex, priya);
    await app.friends.settle(alex, { otherUserId: "u-priya", direction: "iPaidThem", amount: "500", currency: "INR", date: "2026-09-21" });
    expect((await app.friends.balances(alex)).byUser["u-priya"]).toEqual({ INR: 50000 });
  });
});

describe("group membership is re-checked inside the write", () => {
  it("a group expense naming someone removed from the group meanwhile is not saved", async () => {
    await befriend(alex, priya);
    await befriend(alex, rahul);
    const g = await app.friends.createGroup(alex, { name: "Trip", emoji: "✈️", currency: "INR", memberIds: ["u-priya", "u-rahul"] });
    // The use case checked Rahul was in the group; then he is removed before the write runs.
    await app.friends.updateGroup(alex, g.id, { name: "Trip", emoji: "✈️", currency: "INR", memberIds: ["u-priya"] });
    const before = (await app.friends.listExpenses(alex)).length;
    await expect(
      drizzleRepositories.friends.createExpense(
        { groupId: g.id, paidByUserId: "u-alex", amountMinor: 30000, currency: "INR", date: "2026-09-21", label: null, note: null, splitMode: "equal", createdByUserId: "u-alex" },
        [{ userId: "u-alex", shareMinor: 15000 }, { userId: "u-rahul", shareMinor: 15000 }],
        (members) => {
          if (!members.includes("u-rahul")) throw new Error("Rahul is no longer in the group");
        },
      ),
    ).rejects.toThrow("no longer in the group");
    expect((await app.friends.listExpenses(alex)).length).toBe(before);
  });

  it("removing a member checks their balance as it is at the moment of removal", async () => {
    await befriend(alex, priya);
    const g = await app.friends.createGroup(alex, { name: "Trip", emoji: "✈️", currency: "INR", memberIds: ["u-priya"] });
    await app.friends.createExpense(alex, { ...dinner(["u-alex", "u-priya"], "u-alex", "1000"), groupId: g.id });
    await expect(app.friends.updateGroup(alex, g.id, { name: "Trip", emoji: "✈️", currency: "INR", memberIds: [] })).rejects.toMatchObject({ status: 409 });
    expect((await app.friends.getGroup(alex, g.id)).group.members.map((m) => m.userId).sort()).toEqual(["u-alex", "u-priya"]);
  });
});

describe("groups need someone else", () => {
  it("refuses a group with only you in it", async () => {
    await expect(app.friends.createGroup(alex, { name: "Solo", emoji: "🧍", currency: "INR", memberIds: [] })).rejects.toMatchObject({ status: 400 });
    await expect(app.friends.createGroup(alex, { name: "Solo", emoji: "🧍", currency: "INR", memberIds: ["u-alex"] })).rejects.toMatchObject({ status: 400 });
  });
});
