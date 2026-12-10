/**
 * Household read-models against a real (in-memory) SQLite with the real
 * migrations: fair share when people leave and rejoin, and the summaries'
 * input rules.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});
vi.mock("server-only", () => ({}));

import type { MemberContext, UserContext } from "@wepaid/core/application/context";
import { createUseCases } from "@wepaid/core/application/use-cases";
import { resolveMonth } from "@wepaid/core/application/use-cases/summaries";
import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";
import { drizzleRepositories } from "@/infrastructure/repositories";

const app = createUseCases(drizzleRepositories);

const userOf = (id: string, name: string): UserContext => ({ userId: id, user: { id, name, email: `${id}@demo.local` } });
const asha = userOf("u-asha", "Asha");
const bharat = userOf("u-bharat", "Bharat");
const chitra = userOf("u-chitra", "Chitra");

let ctx: MemberContext;
let itemId: string;
let ids: Record<string, string>;

beforeAll(async () => {
  // Only the clock is faked: "today" is 23 Sep 2026 for joins, leaves and ranges.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 8, 23, 12) });
  await runMigrations();
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(async () => {
  for (const t of [schema.expenseParticipants, schema.expenses, schema.items, schema.members, schema.households, schema.personalProfiles, schema.user]) {
    await db.delete(t);
  }
  for (const u of [asha, bharat, chitra]) {
    await db.insert(schema.user).values({ id: u.userId, name: u.user.name, email: u.user.email }).onConflictDoNothing();
  }
  const { household } = await app.household.create(asha, { name: "Home", currency: "INR" });
  for (const u of [bharat, chitra]) await app.household.join(u, { code: household.inviteCode });
  ctx = (await app.household.membershipOf(asha))!;
  ids = Object.fromEntries((await app.household.listMembers(ctx)).map((m) => [m.userId, m.id]));
  itemId = (await app.items.create(ctx, { name: "Kitchen", category: "space", emoji: "🍳" })).id;
});

const spend = (payer: string, amount: string, date: string, participantMemberIds?: string[]) =>
  app.expenses.create(ctx, { itemId, paidByMemberId: ids[payer], amount, date, ...(participantMemberIds ? { participantMemberIds } : {}) });

const byUser = (members: { memberId: string; fairShare: number; paid: number; delta: number; former: boolean }[]) =>
  Object.fromEntries(Object.entries(ids).map(([u, id]) => [u, members.find((m) => m.memberId === id)]));

describe("the household's time zone decides 'today' and 'this month'", () => {
  it("reads the calendar in the household's zone, not the server's", async () => {
    // 30 Sep 2026 19:00 UTC — still September on a UTC server, already 1 October in India.
    vi.setSystemTime(new Date(Date.UTC(2026, 8, 30, 19, 0)));
    try {
      const summaryIn = async (timeZone: string) => {
        await db.update(schema.households).set({ timeZone }).where(eq(schema.households.id, ctx.householdId));
        return app.summaries.dashboard((await app.household.membershipOf(asha))!);
      };
      const india = await summaryIn("Asia/Kolkata");
      expect(india).toMatchObject({ today: "2026-10-01", month: "2026-10" });
      const utc = await summaryIn("UTC");
      expect(utc).toMatchObject({ today: "2026-09-30", month: "2026-09" });
    } finally {
      vi.setSystemTime(new Date(2026, 8, 23, 12));
    }
  });

  it("defaults new households to India time", async () => {
    expect(ctx.household.timeZone).toBe("Asia/Kolkata");
  });
});

describe("fair share when a member leaves", () => {
  beforeEach(async () => {
    await spend("u-asha", "900", "2026-07-01");
    await spend("u-bharat", "300", "2026-08-15");
    await spend("u-chitra", "600", "2026-09-01", [ids["u-asha"], ids["u-chitra"]]);
  });

  it("removing a member does not change anyone else's past share", async () => {
    const before = byUser((await app.summaries.people(ctx, "all")).members);
    await app.household.removeMember(ctx, ids["u-chitra"]);
    const after = await app.summaries.people(ctx, "all");
    const now = byUser(after.members);

    expect(now["u-asha"]!.fairShare).toBe(before["u-asha"]!.fairShare);
    expect(now["u-bharat"]!.fairShare).toBe(before["u-bharat"]!.fairShare);
    // Chitra is still listed — as a former member — with what she paid and owed.
    expect(now["u-chitra"]).toMatchObject({ former: true, paid: 60000, fairShare: before["u-chitra"]!.fairShare });
    expect(after.members.reduce((t, m) => t + m.delta, 0)).toBe(0);
    expect(after.members.reduce((t, m) => t + m.fairShare, 0)).toBe(after.total);
  });

  it("a member leaving keeps the dashboard deltas summing to zero", async () => {
    const chitraCtx = (await app.household.membershipOf(chitra))!;
    await app.household.leave(chitraCtx);
    const dash = await app.summaries.dashboard(ctx, "2026-09");
    expect(dash.people.members.find((m) => m.memberId === ids["u-chitra"])).toMatchObject({ former: true });
    expect(dash.people.members.reduce((t, m) => t + m.delta, 0)).toBe(0);
  });

  it("does not list a former member with nothing in the range", async () => {
    await app.household.removeMember(ctx, ids["u-bharat"]);
    const month = await app.summaries.people(ctx, "month");
    // Bharat was present on 1 Sep, but that expense was only for Asha and Chitra.
    expect(month.members.map((m) => m.memberId)).toEqual([ids["u-asha"], ids["u-chitra"]]);
    expect(month.activeMemberCount).toBe(2);
  });

  it("lists members in join order, never by amount", async () => {
    const people = await app.summaries.people(ctx, "all");
    expect(people.members.map((m) => m.memberId)).toEqual([ids["u-asha"], ids["u-bharat"], ids["u-chitra"]]);
  });
});

describe("summary inputs", () => {
  it("rejects an impossible ?month with a 400 and defaults an absent one", async () => {
    for (const bad of ["2026-13", "2026-00", "2026-9", "abcd", "0000-01", "9999-12"]) {
      await expect(app.summaries.dashboard(ctx, bad)).rejects.toMatchObject({ status: 400 });
      await expect(app.summaries.item(ctx, itemId, bad)).rejects.toMatchObject({ status: 400 });
    }
    expect((await app.summaries.dashboard(ctx)).month).toBe("2026-09");
    expect((await app.summaries.dashboard(ctx, "")).month).toBe("2026-09");
    expect((await app.summaries.dashboard(ctx, "2025-11")).month).toBe("2025-11");
  });

  it("the item year total is the year of ?month, like the dashboard's", async () => {
    await spend("u-asha", "100", "2025-03-01");
    await spend("u-asha", "200", "2025-11-20");
    await spend("u-asha", "400", "2025-12-05");
    await spend("u-asha", "800", "2026-02-01");
    const item = await app.summaries.item(ctx, itemId, "2025-11");
    const dash = await app.summaries.dashboard(ctx, "2025-11");
    expect(item.yearTotal).toBe(30000);
    expect(dash.yearTotal).toBe(30000);
  });
});

describe("comparing with last month", () => {
  it("compares a running month with the same days of last month, and a past month with all of it", async () => {
    // Today is 23 Sep: August's 1–23 against September's 1–23.
    await spend("u-asha", "100", "2026-08-10");
    await spend("u-asha", "900", "2026-08-28");
    await spend("u-asha", "150", "2026-09-05");
    const now = await app.summaries.dashboard(ctx);
    expect(now).toMatchObject({ lastMonthTotal: 100000, lastMonthToDateTotal: 10000, monthToDateDeltaPct: 50 });
    expect(now.monthDeltaPct).toBe(-85); // the frozen whole-month figure is unchanged
    const past = await app.summaries.dashboard(ctx, "2026-08");
    expect(past.lastMonthToDateTotal).toBe(past.lastMonthTotal);
  });

  it("clamps to the length of a shorter last month", async () => {
    vi.setSystemTime(new Date(2026, 2, 31, 12)); // 31 Mar: February has 28 days
    try {
      await spend("u-asha", "280", "2026-02-28");
      expect((await app.summaries.dashboard(ctx)).lastMonthToDateTotal).toBe(28000);
    } finally {
      vi.setSystemTime(new Date(2026, 8, 23, 12));
    }
  });
});

describe("personal summary: paid for the household", () => {
  it("keeps what you paid after you leave", async () => {
    await spend("u-bharat", "300", "2026-09-10");
    await spend("u-bharat", "200", "2026-08-10");
    const bharatCtx = (await app.household.membershipOf(bharat))!;
    const personalCtx = await app.personal.withProfile(bharat);
    expect((await app.summaries.personal(personalCtx, "2026-09")).paidForHousehold).toBe(30000);

    await app.household.leave(bharatCtx);
    const after = await app.summaries.personal(personalCtx, "2026-09");
    expect(after.paidForHousehold).toBe(30000);
    expect(after.householdCurrency).toBe("INR");
    expect((await app.summaries.personal(personalCtx, "2026-08")).paidForHousehold).toBe(20000);
  });
});

describe("personal ledger without a household", () => {
  it("follows the household's zone, keeps the last one's after leaving, and uses the default with none", async () => {
    await db.update(schema.households).set({ timeZone: "Europe/London" }).where(eq(schema.households.id, ctx.householdId));
    const bharatPersonal = await app.personal.withProfile(bharat);
    expect((await app.summaries.personal(bharatPersonal)).timeZone).toBe("Europe/London");
    expect(await app.personal.timeZone(bharatPersonal)).toBe("Europe/London");

    await app.household.leave((await app.household.membershipOf(bharat))!);
    expect((await app.summaries.personal(bharatPersonal)).timeZone).toBe("Europe/London");
    expect(await app.personal.timeZone(bharatPersonal)).toBe("Europe/London");

    const loner = userOf("u-loner", "Loner");
    await db.insert(schema.user).values({ id: loner.userId, name: loner.user.name, email: loner.user.email });
    const lonerPersonal = await app.personal.withProfile(loner);
    const summary = await app.summaries.personal(lonerPersonal);
    expect(summary).toMatchObject({ timeZone: "Asia/Kolkata", householdCurrency: null, paidForHousehold: 0, currency: "INR" });
    expect(await app.personal.timeZone(lonerPersonal)).toBe("Asia/Kolkata");

    // Once their device reports its zone, that is "today" for them (not India time).
    await app.personal.rememberTimeZone(lonerPersonal, "America/New_York");
    const lonerNY = await app.personal.withProfile(loner);
    expect(await app.personal.timeZone(lonerNY)).toBe("America/New_York");
    expect((await app.summaries.personal(lonerNY)).timeZone).toBe("America/New_York");
    await app.personal.rememberTimeZone(lonerNY, "Not/AZone"); // ignored
    expect((await app.personal.withProfile(loner)).profile.timeZone).toBe("America/New_York");
  });
});

describe("no whole-history loads", () => {
  it("the item summary reads only its item; Home reads the household's history once", async () => {
    const otherId = (await app.items.create(ctx, { name: "Car", category: "vehicle", emoji: "🚗" })).id;
    await spend("u-asha", "100", "2026-09-01");
    await app.expenses.create(ctx, { itemId: otherId, paidByMemberId: ids["u-bharat"], amount: "900", date: "2026-09-02" });
    const rows = vi.spyOn(drizzleRepositories.expenses, "rows");
    try {
      const item = await app.summaries.item(ctx, itemId, "2026-09");
      expect(item.allTimeTotal).toBe(10000);
      expect(item.payers.map((p) => p.memberId)).toEqual([ids["u-asha"]]);
      expect(rows).not.toHaveBeenCalled();

      const personalCtx = await app.personal.withProfile(asha);
      await Promise.all([app.summaries.dashboard(ctx), app.summaries.personal(personalCtx)]);
      expect(rows).toHaveBeenCalledTimes(1);
      // …and only the 12 months the chart draws; all-time figures are summed in the database.
      expect(rows).toHaveBeenCalledWith(ctx.householdId, { from: "2025-10-01", to: "2026-09-30" });

      // People reads only the range it shows; Items reads no rows at all.
      rows.mockClear();
      await app.summaries.people(ctx, "month");
      expect(rows).toHaveBeenCalledWith(ctx.householdId, { from: "2026-09-01", to: "2026-09-30" });
      rows.mockClear();
      const overview = await app.summaries.items(ctx);
      expect(rows).not.toHaveBeenCalled();
      expect(overview.items.find((i) => i.item.id === otherId)).toMatchObject({ allTimeTotal: 90000, yearTotal: 90000 });
    } finally {
      rows.mockRestore();
    }
  });
});

describe("one clock", () => {
  it("resolves the month from the moment it is given", () => {
    const newYearsEve = new Date(2026, 11, 31, 23, 59);
    expect(resolveMonth(undefined, newYearsEve)).toBe("2026-12");
    expect(resolveMonth("2027-12", newYearsEve)).toBe("2027-12");
    expect(() => resolveMonth("2028-01", newYearsEve)).toThrow();
  });
});
