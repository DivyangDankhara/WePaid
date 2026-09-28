/**
 * The 0004 migration's backfill: one membership period per existing member,
 * chosen so that nobody's fair share changes on upgrade.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.DATABASE_URL = ":memory:";
});

import { asc } from "drizzle-orm";
import { db, schema } from "@/infrastructure/db/client";
import { runMigrations } from "@/infrastructure/db/migrate";

const backfill = readFileSync(resolve(process.cwd(), "drizzle/0004_member_periods.sql"), "utf8").split("--> statement-breakpoint").at(-1)!;

/** Local noon, so the calendar day is the same in every time zone's "localtime". */
const at = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};

beforeAll(async () => {
  await runMigrations();
});

describe("0004_member_periods backfill", () => {
  it("gives founders, late joiners and leavers the period that keeps today's numbers", async () => {
    for (const id of ["u-a", "u-b", "u-c", "u-d"]) {
      await db.insert(schema.user).values({ id, name: id, email: `${id}@x` });
    }
    const [h] = await db.insert(schema.households).values({ name: "H", inviteCode: "HHHHHHHH", createdAt: at("2026-03-10") }).returning();
    const [a, b, c, d] = await db
      .insert(schema.members)
      .values([
        // Founder: joined the day the household was created.
        { householdId: h.id, userId: "u-a", role: "owner", displayName: "A", color: "#000000", joinedAt: at("2026-03-10") },
        // Joined later, but paid for something before joining.
        { householdId: h.id, userId: "u-b", displayName: "B", color: "#000001", joinedAt: at("2026-05-20") },
        // Joined later, never paid.
        { householdId: h.id, userId: "u-c", displayName: "C", color: "#000002", joinedAt: at("2026-06-01") },
        // Founder who has since left.
        { householdId: h.id, userId: "u-d", displayName: "D", color: "#000003", joinedAt: at("2026-03-10"), leftAt: at("2026-08-31") },
      ])
      .returning();
    const [item] = await db.insert(schema.items).values({ householdId: h.id, name: "Car", category: "vehicle", emoji: "🚗" }).returning();
    await db.insert(schema.expenses).values([
      // Backfilled history, from before the household was created.
      { householdId: h.id, itemId: item.id, paidByMemberId: a.id, createdByMemberId: a.id, amountMinor: 100, date: "2025-11-15" },
      { householdId: h.id, itemId: item.id, paidByMemberId: b.id, createdByMemberId: a.id, amountMinor: 100, date: "2026-05-02" },
    ]);

    await db.delete(schema.memberPeriods); // the migration ran on an empty database
    await db.run(backfill);

    const periods = await db.select().from(schema.memberPeriods).orderBy(asc(schema.memberPeriods.startDate));
    const of = (id: string) => periods.filter((p) => p.memberId === id).map((p) => [p.startDate, p.endDate]);
    expect(of(a.id)).toEqual([["2025-11-15", null]]);
    expect(of(b.id)).toEqual([["2026-05-02", null]]);
    expect(of(c.id)).toEqual([["2026-06-01", null]]);
    expect(of(d.id)).toEqual([["2025-11-15", "2026-08-31"]]);
    expect(periods).toHaveLength(4);
  });
});
