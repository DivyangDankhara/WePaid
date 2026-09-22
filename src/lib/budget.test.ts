import { describe, expect, it } from "vitest";
import { budgetStatus, categorySpend, dailySeries } from "./budget";

describe("budgetStatus", () => {
  it("mid-month, under budget: remaining, per-day allowance and projection", () => {
    // 30-day month, day 10, ₹30,000 budget, ₹8,000 spent → projected ₹24,000
    const s = budgetStatus(3000000, 800000, "2026-09", "2026-09-10");
    expect(s).toMatchObject({ daysInMonth: 30, daysElapsed: 10, daysLeft: 20, remaining: 2200000, projected: 2400000, pace: "under" });
    expect(s.perDayLeft).toBe(110000); // ₹1,100 — whole rupees
    expect(s.ratio).toBeCloseTo(800000 / 3000000);
  });
  it("trending over → watch; already over → over", () => {
    expect(budgetStatus(3000000, 1500000, "2026-09", "2026-09-10").pace).toBe("watch"); // projects 4,500,000
    const over = budgetStatus(3000000, 3100000, "2026-09", "2026-09-25");
    expect(over.pace).toBe("over");
    expect(over.remaining).toBe(-100000);
    expect(over.perDayLeft).toBe(0);
  });
  it("past month is complete; future month has no days elapsed", () => {
    expect(budgetStatus(1000, 500, "2026-08", "2026-09-10")).toMatchObject({ daysElapsed: 31, daysLeft: 0, projected: 500 });
    expect(budgetStatus(1000, 0, "2026-10", "2026-09-10")).toMatchObject({ daysElapsed: 0, daysLeft: 31, projected: 0, pace: "under" });
  });
  it("no budget → ratio 0, pace under, still reports days", () => {
    const s = budgetStatus(null, 12345, "2026-09", "2026-09-21");
    expect(s).toMatchObject({ budget: 0, ratio: 0, pace: "under", daysLeft: 9, perDayLeft: 0 });
  });
  it("last day of month leaves no per-day allowance division by zero", () => {
    const s = budgetStatus(1000, 100, "2026-09", "2026-09-30");
    expect(s.daysLeft).toBe(0);
    expect(s.perDayLeft).toBe(0);
  });
});

describe("budgetStatus per-day rounding", () => {
  it("rounds the daily allowance down to a whole unit", () => {
    // ₹1,000 left over 3 days → ₹333.33 → ₹333
    const s = budgetStatus(200000, 100000, "2026-09", "2026-09-27");
    expect(s.daysLeft).toBe(3);
    expect(s.perDayLeft).toBe(33300);
  });
});

describe("categorySpend", () => {
  const cats = [
    { id: "food", monthlyBudgetMinor: 500000 },
    { id: "fun", monthlyBudgetMinor: 200000 },
    { id: "misc", monthlyBudgetMinor: null },
  ];
  const rows = [
    { categoryId: "food", amountMinor: 120000, date: "2026-09-02" },
    { categoryId: "food", amountMinor: 90000, date: "2026-09-15" },
    { categoryId: "fun", amountMinor: 250000, date: "2026-09-05" },
    { categoryId: "misc", amountMinor: 10000, date: "2026-09-07" },
    { categoryId: "food", amountMinor: 999999, date: "2026-08-30" }, // other month
  ];
  it("sums within the month, attaches status, puts over-budget first", () => {
    const out = categorySpend(rows, cats, "2026-09", "2026-09-21");
    expect(out.map((c) => c.category.id)).toEqual(["fun", "food", "misc"]);
    expect(out[0]).toMatchObject({ spent: 250000, count: 1 });
    expect(out[0].status?.pace).toBe("over");
    expect(out[1]).toMatchObject({ spent: 210000, count: 2 });
    expect(out[2].status).toBeNull();
  });
  it("categories with nothing spent still appear with zero", () => {
    const out = categorySpend([], cats, "2026-09", "2026-09-21");
    expect(out.every((c) => c.spent === 0 && c.count === 0)).toBe(true);
  });
});

describe("dailySeries", () => {
  it("zero-fills every day of the month", () => {
    const s = dailySeries([{ amountMinor: 100, date: "2026-02-03" }, { amountMinor: 50, date: "2026-02-03" }], "2026-02");
    expect(s).toHaveLength(28);
    expect(s[2]).toEqual({ date: "2026-02-03", total: 150 });
    expect(s[0].total).toBe(0);
  });
});
