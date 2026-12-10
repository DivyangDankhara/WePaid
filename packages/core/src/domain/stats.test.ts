import { describe, expect, it } from "vitest";
import {
  costOfOwnership,
  firstPaidDates,
  presenceOf,
  presenceFromPeriods,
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
  it("splits an odd amount without losing a unit", () => {
    const r = memberTotals([e("1", "car", "a", 100, "2026-09-01")], ["a", "b", "c"]);
    expect(r.fairShare).toBe(33); // the average
    // 34 + 33 + 33 — the parts add back up to 100 exactly.
    expect(r.members.map((m) => m.fairShare).sort((x, y) => y - x)).toEqual([34, 33, 33]);
    expect(r.members.find((m) => m.memberId === "a")!.delta).toBe(66);
    expect(r.members.reduce((t, m) => t + m.delta, 0)).toBe(0);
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
  it("a newcomer owes nothing toward spend from before they joined", () => {
    // Expense in March; b joins in December. Shares are per expense, so b was
    // simply not there — they owe none of it, not a pro-rated sliver.
    const r = memberTotals(
      [e("1", "car", "a", 36500, "2026-03-01")],
      [{ id: "a" }, { id: "b", joined: "2026-12-01" }],
      year,
    );
    expect(r.prorated).toBe(true);
    const a = r.members.find((m) => m.memberId === "a")!;
    const b = r.members.find((m) => m.memberId === "b")!;
    expect(b.presence).toBeCloseTo(31 / 365, 5); // still reported, for the UI
    expect(b.fairShare).toBe(0);
    expect(a.fairShare).toBe(36500);
  });

  it("charges a newcomer their full share of what happened after they joined", () => {
    const r = memberTotals(
      [e("1", "car", "a", 1000, "2026-03-01"), e("2", "car", "a", 1000, "2026-12-10")],
      [{ id: "a" }, { id: "b", joined: "2026-12-01" }],
      year,
    );
    expect(r.members.find((m) => m.memberId === "b")!.fairShare).toBe(500);
    expect(r.members.find((m) => m.memberId === "a")!.fairShare).toBe(1500);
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
  it("reports presence over the span of the data, and charges by date", () => {
    const r = memberTotals(
      [e("1", "car", "a", 1000, "2026-01-01"), e("2", "car", "a", 1000, "2026-01-10")],
      [{ id: "a" }, { id: "b", joined: "2026-01-06" }],
    );
    // 10-day span; b present for 5 of them — but only the 10 Jan expense is theirs to share.
    expect(r.members.find((m) => m.memberId === "b")!.presence).toBeCloseTo(0.5, 5);
    expect(r.members.find((m) => m.memberId === "b")!.fairShare).toBe(500);
    expect(r.members.find((m) => m.memberId === "a")!.fairShare).toBe(1500);
  });
  it("plain string ids keep the old equal-split behaviour", () => {
    const r = memberTotals([e("1", "car", "a", 300, "2026-06-01")], ["a", "b", "c"], year);
    expect(r.prorated).toBe(false);
    expect(r.members.every((m) => m.fairShare === 100)).toBe(true);
  });
});

describe("memberTotals when nobody was a member that day", () => {
  it("charges the payer, so the deltas still sum to zero", () => {
    // a left in March and rejoined in June; nobody else was there in April.
    const r = memberTotals([e("1", "car", "a", 400, "2026-04-10")], [{ id: "a", left: "2026-03-31" }]);
    expect(r.members[0]).toMatchObject({ memberId: "a", paid: 400, fairShare: 400, delta: 0 });
  });
});

describe("memberTotals with former members", () => {
  const bills = [
    e("1", "car", "a", 900, "2026-03-01"),
    e("2", "car", "c", 600, "2026-05-01"),
    e("3", "car", "b", 300, "2026-08-01"),
  ];
  it("leaving does not change anyone else's share of past expenses", () => {
    const before = memberTotals(bills, [{ id: "a" }, { id: "b" }, { id: "c" }]);
    // c leaves on 30 June; the August bill was after they left.
    const after = memberTotals(bills, [{ id: "a" }, { id: "b" }, { id: "c", left: "2026-06-30" }]);
    const share = (r: typeof before, id: string) => r.members.find((m) => m.memberId === id)!.fairShare;
    // Before: everyone splits everything (600 each). After: c owes the two bills
    // from their time (300 + 200) and the August one is split by a and b only.
    expect(share(before, "c")).toBe(600);
    expect(share(after, "c")).toBe(500);
    expect(share(after, "a")).toBe(300 + 200 + 150);
    expect(share(after, "b")).toBe(300 + 200 + 150);
    // The past (up to the day c left) is exactly what it was.
    const past = { to: "2026-06-30" };
    for (const id of ["a", "b", "c"]) {
      expect(share(memberTotals(bills, [{ id: "a" }, { id: "b" }, { id: "c", left: "2026-06-30" }], past), id)).toBe(
        share(memberTotals(bills, [{ id: "a" }, { id: "b" }, { id: "c" }], past), id),
      );
    }
    expect(after.members.reduce((t, m) => t + m.delta, 0)).toBe(0);
  });
  it("leaves someone outside the period out of the average", () => {
    const r = memberTotals(
      [e("1", "car", "a", 1000, "2026-06-01")],
      [{ id: "a" }, { id: "b" }, { id: "gone", left: "2025-12-31" }],
      { from: "2026-01-01", to: "2026-12-31" },
    );
    expect(r.fairShare).toBe(500);
    expect(r.prorated).toBe(false);
  });
});

describe("memberTotals with explicit participants", () => {
  const p = (
    id: string,
    paidBy: string,
    amountMinor: number,
    date: string,
    participantIds: string[] | null,
  ): ExpenseRow => ({ id, itemId: "food", paidByMemberId: paidBy, amountMinor, date, label: null, participantIds });

  it("charges only the people who were on the expense", () => {
    // Panipuri: me, wife and mum went; dad and brother did not.
    const r = memberTotals([p("1", "me", 300, "2026-09-20", ["me", "wife", "mum"])], ["me", "wife", "mum", "dad", "bro"]);
    expect(r.members.find((m) => m.memberId === "me")!.fairShare).toBe(100);
    expect(r.members.find((m) => m.memberId === "wife")!.fairShare).toBe(100);
    expect(r.members.find((m) => m.memberId === "mum")!.fairShare).toBe(100);
    expect(r.members.find((m) => m.memberId === "dad")!.fairShare).toBe(0);
    expect(r.members.find((m) => m.memberId === "bro")!.fairShare).toBe(0);
    // It is still household spend: the total counts, and the deltas still net out.
    expect(r.total).toBe(300);
    expect(r.members.reduce((t, m) => t + m.delta, 0)).toBe(0);
  });

  it("flags that shares are not a flat split", () => {
    const all = memberTotals([p("1", "me", 300, "2026-09-20", null)], ["me", "wife", "mum"]);
    expect(all.prorated).toBe(false);
    const some = memberTotals([p("1", "me", 300, "2026-09-20", ["me", "wife"])], ["me", "wife", "mum"]);
    expect(some.prorated).toBe(true);
  });

  it("treats an empty participant list as everyone", () => {
    const r = memberTotals([p("1", "me", 300, "2026-09-20", [])], ["me", "wife", "mum"]);
    expect(r.members.every((m) => m.fairShare === 100)).toBe(true);
  });

  it("mixes shared and everyone expenses in one total", () => {
    const r = memberTotals(
      [
        p("1", "me", 300, "2026-09-20", ["me", "wife"]), // just the two of us
        p("2", "dad", 300, "2026-09-21", null), // the whole house
      ],
      ["me", "wife", "dad"],
    );
    expect(r.members.find((m) => m.memberId === "me")!.fairShare).toBe(250);
    expect(r.members.find((m) => m.memberId === "wife")!.fairShare).toBe(250);
    expect(r.members.find((m) => m.memberId === "dad")!.fairShare).toBe(100);
    expect(r.members.reduce((t, m) => t + m.fairShare, 0)).toBe(600);
  });

  it("drops the share of a participant who has since left", () => {
    const r = memberTotals([p("1", "me", 200, "2026-09-20", ["me", "gone"])], ["me"]);
    expect(r.members.find((m) => m.memberId === "me")!.fairShare).toBe(100);
    expect(r.total).toBe(200);
  });
});

describe("membership periods", () => {
  const bill = (id: string, date: string) => e(id, "house", "a", 30000, date);
  // Household created 10 Jan 2025 by A and B; C joined 1 Mar 2025.
  // B left 1 Dec 2025 and came back 1 Apr 2026.
  const periods = [
    { id: "a", periods: [{ startDate: "2025-01-10", endDate: null }] },
    {
      id: "b",
      periods: [
        { startDate: "2026-04-01", endDate: null },
        { startDate: "2025-01-10", endDate: "2025-12-01" },
      ],
    },
    { id: "c", periods: [{ startDate: "2025-03-01", endDate: null }] },
  ];
  const bills = [bill("1", "2025-02-01"), bill("2", "2025-06-01"), bill("3", "2026-02-01"), bill("4", "2026-05-01")];
  const share = (r: ReturnType<typeof memberTotals>, id: string) => r.members.find((m) => m.memberId === id)!.fairShare;

  it("a rejoiner is charged for their time here, never for the time away", () => {
    const r = memberTotals(bills, presenceFromPeriods(periods));
    expect(share(r, "a")).toBe(50000);
    expect(share(r, "b")).toBe(35000);
    expect(share(r, "c")).toBe(35000);
    expect(r.members.reduce((t, m) => t + m.delta, 0)).toBe(0);
  });

  it("founders (earliest member-since) share what is dated before anyone joined", () => {
    const presence = presenceFromPeriods(periods);
    expect(presence.find((p) => p.id === "a")!.periods![0].from).toBeNull();
    expect(presence.find((p) => p.id === "b")!.periods!.map((p) => p.from)).toEqual([null, "2026-04-01"]);
    expect(presence.find((p) => p.id === "c")!.periods![0].from).toBe("2025-03-01");
    const r = memberTotals([bill("0", "2024-06-01")], presence);
    expect(share(r, "a")).toBe(15000);
    expect(share(r, "b")).toBe(15000);
    expect(share(r, "c")).toBe(0);
  });

  it("moving a late joiner's member-since back makes them a founder", () => {
    const edited = periods.map((m) => (m.id === "c" ? { ...m, periods: [{ startDate: "2025-01-10", endDate: null }] } : m));
    const r = memberTotals([bill("0", "2024-06-01")], presenceFromPeriods(edited));
    expect(share(r, "c")).toBe(10000);
  });

  it("reports presence over all their periods, counting an overlap once", () => {
    const r = memberTotals([], presenceFromPeriods(periods), { from: "2025-11-01", to: "2026-04-30" });
    // B: 1 Nov – 1 Dec (31 days) + 1 – 30 Apr (30 days) of 181 days.
    expect(r.members.find((m) => m.memberId === "b")!.presence).toBeCloseTo(61 / 181, 5);
    const same = memberTotals([], [{ id: "x", periods: [{ from: "2026-01-01", to: "2026-01-10" }, { from: "2026-01-10", to: null }] }], {
      from: "2026-01-01",
      to: "2026-01-31",
    });
    expect(same.members[0].presence).toBe(1);
  });

  it("someone with no periods is never present", () => {
    const r = memberTotals([bill("1", "2026-05-01")], [{ id: "a" }, { id: "ghost", periods: [] }]);
    expect(share(r, "ghost")).toBe(0);
    expect(share(r, "a")).toBe(30000);
  });
});

describe("labelBreakdown casing", () => {
  it("merges labels that differ only in case, under the most-used spelling", () => {
    const out = labelBreakdown([
      e("1", "kitchen", "a", 100, "2026-09-01", "Groceries"),
      e("2", "kitchen", "a", 200, "2026-09-02", "groceries"),
      e("3", "kitchen", "a", 300, "2026-09-03", "Groceries"),
      e("4", "kitchen", "a", 50, "2026-09-04", "Gas"),
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ label: "Groceries", total: 600, count: 3 });
    expect(out[0].share).toBeCloseTo(600 / 650, 5);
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
    expect(o.perMonth).toBe(Math.round(61350000 / (356 / 30.4375))); // 1 Oct – 21 Sep: 356 days
  });
  it("falls back to first expense date when no purchase info", () => {
    const o = costOfOwnership({ purchasePriceMinor: null, purchaseDate: null }, carRows, "2026-09-21");
    // 15 Aug – 21 Sep is 38 days: one and a quarter months, not two calendar months.
    expect(o).toMatchObject({ purchase: 0, running: 1350000, total: 1350000, months: 1, since: "2026-08-15" });
    expect(o.perMonth).toBe(Math.round(1350000 / (38 / 30.4375)));
  });
  it("copes with no expenses at all", () => {
    const o = costOfOwnership({ purchasePriceMinor: null, purchaseDate: null }, [], "2026-09-21");
    expect(o).toEqual({ purchase: 0, running: 0, total: 0, months: 1, perMonth: 0, since: null });
  });
  it("starts the clock at the first expense when it predates the purchase date", () => {
    // The dog: vet bills from June, adoption entered as 1 August.
    const dog = [e("1", "dog", "a", 30000, "2026-06-10"), e("2", "dog", "a", 30000, "2026-09-01")];
    const o = costOfOwnership({ purchasePriceMinor: 0, purchaseDate: "2026-08-01" }, dog, "2026-09-21");
    expect(o).toMatchObject({ running: 60000, since: "2026-06-10", months: 3, perMonth: Math.round(60000 / (104 / 30.4375)) });
  });
  it("buying on the 30th instead of the 1st doesn't halve the monthly figure", () => {
    const late = costOfOwnership({ purchasePriceMinor: 100000, purchaseDate: "2026-11-30" }, [], "2026-12-01");
    const early = costOfOwnership({ purchasePriceMinor: 100000, purchaseDate: "2026-12-01" }, [], "2026-12-01");
    expect(late.perMonth).toBe(early.perMonth);
  });
  it("does not squeeze everything into one month for a purchase date in the future", () => {
    const laptop = [e("1", "laptop", "a", 50000, "2026-03-05")];
    const o = costOfOwnership({ purchasePriceMinor: 1200000, purchaseDate: "2026-09-30" }, laptop, "2026-09-21");
    expect(o).toMatchObject({ since: "2026-03-05", months: 7, total: 1250000 });
    const planned = costOfOwnership({ purchasePriceMinor: 1200000, purchaseDate: "2026-12-01" }, [], "2026-09-21");
    expect(planned).toMatchObject({ since: "2026-12-01", months: 1 });
  });
});

describe("wholePercents", () => {
  it("adds up to exactly 100", async () => {
    const { wholePercents } = await import("./stats");
    expect(wholePercents([1, 1, 1])).toEqual([34, 33, 33]);
    expect(wholePercents([120471, 36564, 119903]).reduce((a, b) => a + b, 0)).toBe(100);
    expect(wholePercents([0, 0])).toEqual([0, 0]);
  });
});
