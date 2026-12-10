/**
 * Household membership rules against a real (in-memory) SQLite with the real
 * migrations: currency changes, ownership and the invite code.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});
vi.mock("server-only", () => ({}));

import type { MemberContext, UserContext } from "@wepaid/core/application/context";
import { createUseCases } from "@wepaid/core/application/use-cases";
import { JOIN_ATTEMPTS } from "@wepaid/core/application/use-cases/household";
import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";
import { drizzleRepositories } from "@/infrastructure/repositories";

const app = createUseCases(drizzleRepositories);

const userOf = (id: string, name: string): UserContext => ({ userId: id, user: { id, name, email: `${id}@demo.local` } });
const asha = userOf("u-asha", "Asha");
const bharat = userOf("u-bharat", "Bharat");
const chitra = userOf("u-chitra", "Chitra");

let ctx: MemberContext;
let code: string;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 8, 23, 12) });
  await runMigrations();
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(async () => {
  vi.setSystemTime(new Date(2026, 8, 23, 12));
  for (const t of [schema.expenseParticipants, schema.expenses, schema.items, schema.members, schema.households, schema.personalProfiles, schema.user, schema.rateLimit]) {
    await db.delete(t);
  }
  for (const u of [asha, bharat, chitra]) {
    await db.insert(schema.user).values({ id: u.userId, name: u.user.name, email: u.user.email }).onConflictDoNothing();
  }
  const { household } = await app.household.create(asha, { name: "Home", currency: "INR" });
  code = household.inviteCode;
  ctx = (await app.household.membershipOf(asha))!;
});

const refresh = async (u: UserContext) => (await app.household.membershipOf(u))!;

describe("time zone", () => {
  it("defaults to India time, and keeps a zone given at creation", async () => {
    expect(ctx.household.timeZone).toBe("Asia/Kolkata");
    await app.household.leave(ctx);
    const { household } = await app.household.create(asha, { name: "London flat", currency: "GBP", timeZone: "Europe/London" });
    expect(household.timeZone).toBe("Europe/London");
  });

  it("rejects a zone that doesn't exist", async () => {
    await expect(app.household.update(ctx, { name: "Home", currency: "INR", timeZone: "Mars/Olympus" })).rejects.toMatchObject({ status: 400 });
  });

  it("can be changed by the owner, and is left alone when an edit omits it", async () => {
    await app.household.update(ctx, { name: "Home", currency: "INR", timeZone: "Asia/Dubai" });
    expect((await refresh(asha)).household.timeZone).toBe("Asia/Dubai");
    await app.household.update(await refresh(asha), { name: "Renamed", currency: "INR" });
    expect((await refresh(asha)).household).toMatchObject({ name: "Renamed", timeZone: "Asia/Dubai" });
  });
});

describe("changing the currency", () => {
  it("is free while nothing is recorded", async () => {
    expect(await app.household.allowedCurrencies(ctx)).toContain("JPY");
    const h = await app.household.update(ctx, { name: "Home", currency: "JPY" });
    expect(h.currency).toBe("JPY");
  });

  it("refuses a change of decimals once an expense exists (409), and allows a same-decimals relabel", async () => {
    const itemId = (await app.items.create(ctx, { name: "Kitchen", category: "space", emoji: "🍳" })).id;
    await app.expenses.create(ctx, { itemId, paidByMemberId: ctx.member.id, amount: "1500", date: "2026-09-20" });

    await expect(app.household.update(ctx, { name: "Home", currency: "JPY" })).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("relabelled, not converted"),
    });
    const allowed = await app.household.allowedCurrencies(ctx);
    expect(allowed).toContain("USD");
    expect(allowed).not.toContain("JPY");

    const h = await app.household.update(ctx, { name: "Home", currency: "USD" });
    expect(h.currency).toBe("USD");
    const [row] = await app.expenses.list(await refresh(asha));
    expect(row.amountMinor).toBe(150000); // relabelled, not rescaled
  });

  it("counts an item's purchase price as a recorded amount", async () => {
    await app.items.create(ctx, { name: "Car", category: "vehicle", emoji: "🚗", purchasePrice: "500000" });
    await expect(app.household.update(ctx, { name: "Home", currency: "JPY" })).rejects.toMatchObject({ status: 409 });
  });
});

describe("membership periods", () => {
  const days = (n: number) => vi.setSystemTime(new Date(2026, 8, 23 + n, 12));
  afterEach(() => days(0));

  it("joining, leaving and rejoining open and close periods; the first join date is kept", async () => {
    const joined = await app.household.join(bharat, { code });
    days(10); // 3 Oct: Bharat leaves
    await app.household.leave((await refresh(bharat))!);
    days(30); // 23 Oct: back again
    const back = await app.household.join(bharat, { code });
    expect(back.member.id).toBe(joined.member.id);
    expect(back.member.joinedAt).toEqual(joined.member.joinedAt);

    const periods = (await app.household.periods(await refresh(asha))).filter((p) => p.memberId === joined.member.id);
    expect(periods.map((p) => [p.startDate, p.endDate])).toEqual([
      ["2026-09-23", "2026-10-03"],
      ["2026-10-23", null],
    ]);
  });

  it("does not charge a rejoiner for the time away", async () => {
    await app.household.join(bharat, { code });
    days(10);
    await app.household.leave((await refresh(bharat))!);
    days(30);
    await app.household.join(bharat, { code });
    const a = await refresh(asha);
    const itemId = (await app.items.create(a, { name: "Kitchen", category: "space", emoji: "🍳" })).id;
    const spend = (date: string) => app.expenses.create(a, { itemId, paidByMemberId: a.member.id, amount: "100", date });
    await spend("2026-10-01"); // both here
    await spend("2026-10-15"); // Bharat away
    await spend("2026-10-23"); // Bharat back
    const people = await app.summaries.people(a, "all");
    const bharatRow = people.members.find((m) => m.memberId !== a.member.id)!;
    expect(bharatRow.fairShare).toBe(10000);
    expect(bharatRow.since).toBe("2026-09-23");
    expect(people.members.reduce((t, m) => t + m.delta, 0)).toBe(0);
  });

  it("the owner can move a member's member-since back, making them a founder", async () => {
    days(1); // Bharat joins the day after the household was created
    const { member } = await app.household.join(bharat, { code });
    const a = await refresh(asha);
    const itemId = (await app.items.create(a, { name: "Car", category: "vehicle", emoji: "🚗" })).id;
    // Last year's insurance, backfilled.
    await app.expenses.create(a, { itemId, paidByMemberId: a.member.id, amount: "1000", date: "2025-12-01" });
    const share = async () => (await app.summaries.people(a, "all")).members.find((m) => m.memberId === member.id)!.fairShare;
    expect(await share()).toBe(0);

    await expect(app.household.setMemberSince((await refresh(bharat))!, member.id, { memberSince: "2026-09-23" })).rejects.toMatchObject({
      status: 403,
    });
    await expect(app.household.setMemberSince(a, member.id, { memberSince: "2026-13-01" })).rejects.toMatchObject({ status: 400 });
    await app.household.setMemberSince(a, member.id, { memberSince: "2026-09-23" });
    expect(await share()).toBe(50000);
  });

  it("member-since can't be moved past the end of the first stay", async () => {
    const { member } = await app.household.join(bharat, { code });
    days(5);
    await app.household.leave((await refresh(bharat))!);
    await expect(app.household.setMemberSince(ctx, member.id, { memberSince: "2026-09-29" })).rejects.toMatchObject({ status: 400 });
    await app.household.setMemberSince(ctx, member.id, { memberSince: "2026-09-01" });
  });
});

describe("guessing invite codes", () => {
  it("allows 10 wrong codes in 15 minutes, then refuses even the right one until the window ends", async () => {
    for (let i = 0; i < JOIN_ATTEMPTS.max; i++) {
      await expect(app.household.join(bharat, { code: "QQQQQQQQ" })).rejects.toMatchObject({ status: 400 });
    }
    const blocked = await app.household.join(bharat, { code }).catch((e) => e);
    expect(blocked).toMatchObject({ status: 429, code: "rate_limited" });
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    // Someone else is not slowed down by Bharat's guesses.
    await app.household.join(chitra, { code });

    vi.setSystemTime(new Date(Date.now() + JOIN_ATTEMPTS.windowMs + 1000));
    await app.household.join(bharat, { code });
  });
});

describe("ownership and the invite code", () => {
  it("rotates the code when a member is removed, so they can't walk back in", async () => {
    const { member } = await app.household.join(bharat, { code });
    const { inviteCode } = await app.household.removeMember(ctx, member.id);
    expect(inviteCode).not.toBe(code);
    await expect(app.household.join(bharat, { code })).rejects.toMatchObject({ status: 400 });
    await app.household.join(bharat, { code: inviteCode });
  });

  it("rotates the code when the last member leaves, and hands the new one to them", async () => {
    await app.household.join(bharat, { code });
    expect(await app.household.leave((await refresh(bharat))!)).toEqual({ inviteCode: null });
    const { inviteCode } = await app.household.leave(ctx);
    expect(inviteCode).toMatch(/^[A-Z2-9]{8}$/);
    await expect(app.household.join(bharat, { code })).rejects.toMatchObject({ status: 400 });

    // Whoever comes back first into an ownerless household becomes its owner.
    const back = await app.household.join(bharat, { code: inviteCode! });
    expect(back.member.role).toBe("owner");
    // The old owner rejoining does not make a second owner.
    const asha2 = await app.household.join(asha, { code: inviteCode! });
    expect(asha2.member.role).toBe("member");
  });

  it("a leave that races a transfer of ownership can't leave the household without an owner", async () => {
    await app.household.join(bharat, { code });
    await app.household.join(chitra, { code });
    // Bharat's request was authorised as a plain member…
    const bharatStale = await refresh(bharat);
    // …but ownership comes to him before his leave is written.
    await app.household.transferOwnership(ctx, bharatStale.member.id);
    await expect(app.household.leave(bharatStale)).rejects.toMatchObject({ status: 409 });
    const members = await app.household.listMembers(ctx);
    expect(members.filter((m) => m.role === "owner").map((m) => m.userId)).toEqual(["u-bharat"]);
    expect(members.map((m) => m.userId).sort()).toEqual(["u-asha", "u-bharat", "u-chitra"]);
  });

  it("an owner can't leave behind members with no owner, even when the check above it was passed", async () => {
    // The repository re-checks inside the write: a join may land after the use case's check.
    await app.household.join(bharat, { code });
    const result = await drizzleRepositories.members.end(ctx.member.id, { leftAt: new Date(), endDate: "2026-09-23" });
    expect(result.ownerless).toBe(true);
    expect((await refresh(asha)).member.role).toBe("owner");
  });

  it("a stale transfer can't create a second owner", async () => {
    const b = await app.household.join(bharat, { code });
    const c = await app.household.join(chitra, { code });
    await app.household.transferOwnership(ctx, b.member.id);
    // Asha's context is stale: she still looks like the owner.
    await expect(app.household.transferOwnership(ctx, c.member.id)).rejects.toMatchObject({ status: 409 });
    const owners = (await app.household.listMembers(ctx)).filter((m) => m.role === "owner");
    expect(owners.map((m) => m.id)).toEqual([b.member.id]);
  });

  it("a double create makes one household", async () => {
    await db.delete(schema.members);
    const results = await Promise.allSettled([
      app.household.create(asha, { name: "One", currency: "INR" }),
      app.household.create(asha, { name: "Two", currency: "INR" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    // The second waited for the first transaction, then saw the membership: a clean 409, not a database error.
    expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { status: 409 } });
    expect((await db.select().from(schema.members)).length).toBe(1);
  });

  it("trims and caps the account name used as a display name", async () => {
    const long = userOf("u-long", `  ${"x".repeat(80)}  `);
    await db.insert(schema.user).values({ id: long.userId, name: long.user.name, email: long.user.email });
    const { member } = await app.household.join(long, { code });
    expect(member.displayName).toBe("x".repeat(60));
  });
});

describe("member since", () => {
  it("can't be set after the household's today", async () => {
    await app.household.join(bharat, { code });
    const b = await refresh(bharat);
    await expect(app.household.setMemberSince(ctx, b.member.id, { memberSince: "2026-09-24" })).rejects.toMatchObject({ status: 400 });
    await app.household.setMemberSince(ctx, b.member.id, { memberSince: "2026-09-23" });
  });
});

describe("member colours", () => {
  it("accepts only palette colours, but keeps one a member already has", async () => {
    await expect(app.household.updateProfile(ctx, { displayName: "Asha", color: "#ffffff" })).rejects.toMatchObject({ status: 400 });
    const updated = await app.household.updateProfile(ctx, { displayName: "Asha", color: "#E87BA4" });
    expect(updated.color).toBe("#e87ba4");
    // A colour from before the rule can be kept while the name changes.
    await db.update(schema.members).set({ color: "#123456" });
    const legacy = await app.household.updateProfile(await refresh(asha), { displayName: "Asha K", color: "#123456" });
    expect(legacy).toMatchObject({ displayName: "Asha K", color: "#123456" });
  });

  it("gives a joiner a free colour, then the least-used one", async () => {
    await app.household.join(bharat, { code });
    const b = await refresh(bharat);
    expect(b.member.color).not.toBe(ctx.member.color);
  });
});

describe("argument types (server actions can send anything)", () => {
  it("rejects a member id that is not a string with a 400, not a crash", async () => {
    for (const bad of [42, {}, null, "", "x".repeat(65)] as unknown as string[]) {
      await expect(app.household.removeMember(ctx, bad)).rejects.toMatchObject({ status: 400 });
      await expect(app.household.transferOwnership(ctx, bad)).rejects.toMatchObject({ status: 400 });
      await expect(app.household.setMemberSince(ctx, bad, { memberSince: "2026-09-01" })).rejects.toMatchObject({ status: 400 });
    }
    await expect(app.household.update(ctx, "Home")).rejects.toMatchObject({ status: 400 });
    await expect(app.household.join(bharat, { code: 12345678 })).rejects.toMatchObject({ status: 400 });
    await expect(app.household.setMemberSince(ctx, ctx.member.id, { memberSince: 20260901 })).rejects.toMatchObject({ status: 400 });
  });
});
