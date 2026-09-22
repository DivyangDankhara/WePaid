import { describe, expect, it } from "vitest";
import {
  costOfOwnership,
  firstPaidDates,
  presenceOf,
  itemMemberMatrix,
  itemTotals,
  labelBreakdown,
  memberTotals,
  monthlySeries,
  rankItems,
  type ExpenseRow,
} from "./stats";

const e = (
  id: string,
  itemId: string,
  paidByMemberId: string,
  amountMinor: number,
  date: string,
  label: string | null = null,
): ExpenseRow => ({ id, itemId, paidByMemberId, amountMinor, date, label });

// Household: alex, sam. Items: car, kitchen.
const rows: ExpenseRow[] = [
  e("1", "car", "alex", 300000, "2026-09-02", "Fuel"),
  e("2", "car", "sam", 250000, "2026-09-10", "Fuel"),
  e("3", "car", "alex", 800000, "2026-08-15", "Service"),
  e("4", "kitchen", "sam", 450000, "2026-09-05", "Groceries"),
  e("5", "kitchen", "sam", 120000, "2026-07-20", null),
  e("6", "kitchen", "alex", 90000, "2025-12-31", "Gas"),
];

describe("itemTotals / rankItems", () => {
  it("sums per item with count and last date", () => {
    const t = itemTotals(rows);
    expect(t.get("car")).toEqual({ itemId: "car", total: 1350000, count: 3, lastDate: "2026-09-10" });
    expect(t.get("kitchen")).toEqual({ itemId: "kitchen", total: 660000, count: 3, lastDate: "2026-09-05" });
  });
  it("respects inclusive ranges", () => {
    const t = itemTotals(rows, { from: "2026-09-01", to: "2026-09-30" });
    expect(t.get("car")?.total).toBe(550000);
    expect(t.get("kitchen")?.total).toBe(450000);
    expect(itemTotals(rows, { from: "2026-09-10", to: "2026-09-10" }).get("car")?.total).toBe(250000);
  });
  it("ranks with shares summing to 1", () => {
    const ranked = rankItems(itemTotals(rows));
    expect(ranked.map((r) => r.itemId)).toEqual(["car", "kitchen"]);
    expect(ranked.reduce((s, r) => s + r.share, 0)).toBeCloseTo(1);
  });
  it("empty input gives empty map and zero shares", () => {
    expect(itemTotals([]).size).toBe(0);
    expect(rankItems(new Map())).toEqual([]);
  });
});

describe("monthlySeries", () => {
  it("zero-fills and orders oldest to newest", () => {
    const s = monthlySeries(rows, 4, "2026-09");
    expect(s.map((p) => p.month)).toEqual(["2026-06", "2026-07", "2026-08", "2026-09"]);
    expect(s.map((p) => p.total)).toEqual([0, 120000, 800000, 1000000]);
    expect(s[3].count).toBe(3);
  });
  it("ignores rows outside the window", () => {
    const s = monthlySeries(rows, 1, "2026-09");
    expect(s).toEqual([{ month: "2026-09", total: 1000000, count: 3 }]);
  });
});

describe("labelBreakdown", () => {
  it("groups by label, folds null into Unlabelled, sorts desc", () => {
    const b = labelBreakdown(rows.filter((r) => r.itemId === "kitchen"));
    expect(b.map((x) => x.label)).toEqual(["Groceries", "Unlabelled", "Gas"]);
    expect(b[1]).toMatchObject({ total: 120000, count: 1 });
    expect(b.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1);
  });
});

describe("memberTotals", () => {
  it("computes paid, equal fair share and delta", () => {
    const r = memberTotals(rows, ["alex", "sam"]);
    expect(r.total).toBe(2010000);
    expect(r.fairShare).toBe(1005000);
    const alex = r.members.find((m) => m.memberId === "alex")!;
    const sam = r.members.find((m) => m.memberId === "sam")!;
    expect(alex.paid).toBe(1190000);
    expect(sam.paid).toBe(820000);
    expect(alex.delta).toBe(185000);
    expect(sam.delta).toBe(-185000);
    expect(r.members[0].memberId).toBe("alex"); // sorted by paid desc
  });
  it("rounds fair share for odd splits", () => {
    const r = memberTotals([e("1", "car", "a", 100, "2026-09-01")], ["a", "b", "c"]);
    expect(r.fairShare).toBe(33);
    expect(r.members.find((m) => m.memberId === "a")!.delta).toBe(67);
  });
  it("counts money from departed members in the total but gives them no row", () => {
    const r = memberTotals(rows, ["alex"]);
    expect(r.total).toBe(2010000);
    expect(r.members).toHaveLength(1);
    expect(r.members[0].fairShare).toBe(2010000);
  });
  it("handles no members and no expenses", () => {
    expect(memberTotals([], [])).toEqual({ total: 0, fairShare: 0, prorated: false, members: [] });
    const r = memberTotals([], ["a"]);
    expect(r.members[0]).toMatchObject({ paid: 0, fairShare: 0, delta: 0, share: 0 });
  });
});

describe("memberTotals pro-rating", () => {
  const year = { from: "2026-01-01", to: "2026-12-31" };
  it("a member present all period gets a full share; a newcomer gets a share proportional to their days", () => {
    // 365-day year; newcomer joins 1 Dec → present 31/365 of it.
    const r = memberTotals(
      [e("1", "car", "a", 36500, "2026-03-01")],
      [{ id: "a" }, { id: "b", joined: "2026-12-01" }],
      year,
    );
    expect(r.prorated).toBe(true);
    const a = r.members.find((m) => m.memberId === "a")!;
    const b = r.members.find((m) => m.memberId === "b")!;
    expect(b.presence).toBeCloseTo(31 / 365, 5);
    // shares split by weight: a gets 365/(365+31), b gets 31/(365+31)
    expect(a.fairShare + b.fairShare).toBeGreaterThanOrEqual(36499);
    expect(a.fairShare + b.fairShare).toBeLessThanOrEqual(36501);
    expect(b.fairShare).toBe(Math.round((36500 * (31 / 365)) / (1 + 31 / 365)));
    expect(a.delta).toBe(36500 - a.fairShare);
  });
  it("someone who left before the period owes nothing; someone who joined after owes nothing", () => {
    const r = memberTotals(
      [e("1", "car", "a", 1000, "2026-06-01")],
      [{ id: "a" }, { id: "gone", left: "2025-12-31" }, { id: "future", joined: "2027-01-05" }],
      year,
    );
    expect(r.members.find((m) => m.memberId === "gone")!.fairShare).toBe(0);
    expect(r.members.find((m) => m.memberId === "future")!.fairShare).toBe(0);
    expect(r.members.find((m) => m.memberId === "a")!.fairShare).toBe(1000);
  });
  it("without a range, pro-rates over the span of the data", () => {
    const r = memberTotals(
      [e("1", "car", "a", 1000, "2026-01-01"), e("2", "car", "a", 1000, "2026-01-10")],
      [{ id: "a" }, { id: "b", joined: "2026-01-06" }],
    );
    // 10-day span; b present for 5 of them.
    expect(r.members.find((m) => m.memberId === "b")!.presence).toBeCloseTo(0.5, 5);
    expect(r.fairShare).toBe(Math.round(2000 / 1.5));
  });
  it("plain string ids keep the old equal-split behaviour", () => {
    const r = memberTotals([e("1", "car", "a", 300, "2026-06-01")], ["a", "b", "c"], year);
    expect(r.prorated).toBe(false);
    expect(r.members.every((m) => m.fairShare === 100)).toBe(true);
  });
});

describe("presenceOf", () => {
  const created = new Date(2026, 8, 21, 10, 0); // household created 21 Sep 2026
  it("founders who joined on creation day are always present", () => {
    const p = presenceOf({ id: "a", joinedAt: new Date(2026, 8, 21, 10, 5), leftAt: null }, { householdCreatedAt: created });
    expect(p).toEqual({ id: "a", joined: null, left: null });
  });
  it("later joiners are present from their join date", () => {
    const p = presenceOf({ id: "b", joinedAt: new Date(2026, 9, 3), leftAt: null }, { householdCreatedAt: created });
    expect(p.joined).toBe("2026-10-03");
  });
  it("a payment before the join date pulls presence back to that payment", () => {
    const firstPaid = firstPaidDates([e("1", "car", "b", 100, "2026-05-15")]);
    const p = presenceOf({ id: "b", joinedAt: new Date(2026, 9, 3), leftAt: null }, { householdCreatedAt: created, firstPaid });
    expect(p.joined).toBe("2026-05-15");
  });
  it("records leaving", () => {
    const p = presenceOf({ id: "c", joinedAt: new Date(2026, 9, 3), leftAt: new Date(2026, 10, 1) }, { householdCreatedAt: created });
    expect(p.left).toBe("2026-11-01");
  });
});

describe("itemMemberMatrix", () => {
  it("builds cells with row/column/grand totals and max cell", () => {
    const m = itemMemberMatrix(rows);
    expect(m.cells.get("car")?.get("alex")).toBe(1100000);
    expect(m.cells.get("car")?.get("sam")).toBe(250000);
    expect(m.cells.get("kitchen")?.get("sam")).toBe(570000);
    expect(m.cells.get("kitchen")?.get("alex")).toBe(90000);
    expect(m.itemTotals.get("car")).toBe(1350000);
    expect(m.memberTotals.get("sam")).toBe(820000);
    expect(m.grand).toBe(2010000);
    expect(m.max).toBe(1100000);
  });
});

describe("costOfOwnership", () => {
  const carRows = rows.filter((r) => r.itemId === "car");
  it("adds purchase price to running cost and divides by months since purchase", () => {
    const o = costOfOwnership({ purchasePriceMinor: 60000000, purchaseDate: "2025-10-01" }, carRows, "2026-09-21");
    expect(o).toMatchObject({ purchase: 60000000, running: 1350000, total: 61350000, months: 12, since: "2025-10-01" });
    expect(o.perMonth).toBe(Math.round(61350000 / 12));
  });
  it("falls back to first expense date when no purchase info", () => {
    const o = costOfOwnership({ purchasePriceMinor: null, purchaseDate: null }, carRows, "2026-09-21");
    expect(o).toMatchObject({ purchase: 0, running: 1350000, total: 1350000, months: 2, since: "2026-08-15" });
  });
  it("copes with no expenses at all", () => {
    const o = costOfOwnership({ purchasePriceMinor: null, purchaseDate: null }, [], "2026-09-21");
    expect(o).toEqual({ purchase: 0, running: 0, total: 0, months: 1, perMonth: 0, since: null });
  });
});
