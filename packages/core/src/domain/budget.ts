/**
 * Budget pacing maths. Pure; callers pass "today" so it stays testable.
 */
import { monthRange } from "@wepaid/core/domain/dates";

/**
 * under = fine · watch = trending to finish over budget · over = already over.
 * "watch" waits for the first week (a bill paid on the 1st is not a trend) and never fires
 * while spend is exactly on budget.
 */
export type Pace = "under" | "watch" | "over";

export type BudgetStatus = {
  budget: number;
  spent: number;
  /** budget − spent; negative when over. */
  remaining: number;
  /** spent ÷ budget, uncapped (1.2 = 20% over). 0 when there is no budget. */
  ratio: number;
  daysInMonth: number;
  /** Days elapsed including today (1..daysInMonth); full month when viewing a past month. */
  daysElapsed: number;
  daysLeft: number;
  /**
   * What you can spend per day, today included, and still land on budget (0 if over, or the month
   * is over). On the last day it is everything that is left.
   */
  perDayLeft: number;
  /** Straight-line projection of month-end spend from the pace so far. */
  projected: number;
  pace: Pace;
};

/** Before this day of the month a run-rate says nothing: one weekly shop or the rent looks like a trend. */
export const PACE_FROM_DAY = 7;

function daysIn(monthKey: string) {
  return Number(monthRange(monthKey).to.slice(-2));
}

/**
 * How a month is going against a budget. `today` is ISO; if it falls outside
 * `monthKey` the month is treated as complete (past) or not started (future).
 */
export function budgetStatus(
  budget: number | null,
  spent: number,
  monthKey: string,
  today: string,
  /** minor units per whole unit, so the per-day figure is a round number (100 for ₹/$/€) */
  unit = 100,
): BudgetStatus {
  const daysInMonth = daysIn(monthKey);
  const todayMonth = today.slice(0, 7);
  const daysElapsed = todayMonth === monthKey ? Number(today.slice(-2)) : today > monthKey ? daysInMonth : 0;
  const daysLeft = daysInMonth - daysElapsed;
  const b = budget ?? 0;
  const remaining = b - spent;
  const projected = daysElapsed > 0 ? Math.round((spent / daysElapsed) * daysInMonth) : 0;
  const ratio = b > 0 ? spent / b : 0;
  // Today can still be spent, so it counts as one of the days the remainder covers.
  const spendableDays = daysElapsed > 0 && daysElapsed <= daysInMonth && todayMonth === monthKey ? daysLeft + 1 : daysLeft;
  const perDayLeft = b > 0 && spendableDays > 0 && remaining > 0 ? Math.floor(remaining / spendableDays / unit) * unit : 0;

  let pace: Pace = "under";
  if (b > 0 && spent > b) pace = "over";
  else if (b > 0 && spent < b && daysElapsed >= PACE_FROM_DAY && projected > b) pace = "watch";

  return { budget: b, spent, remaining, ratio, daysInMonth, daysElapsed, daysLeft, perDayLeft, projected, pace };
}

export type CategorySpend<T> = { category: T; spent: number; count: number; status: BudgetStatus | null };

/**
 * Spend per category for one month, with budget status where a budget exists.
 * Sorted: over-budget first, then by spend desc.
 */
export function categorySpend<T extends { id: string; monthlyBudgetMinor: number | null }>(
  rows: { categoryId: string; amountMinor: number; date: string }[],
  categories: T[],
  monthKey: string,
  today: string,
  /** Minor units per whole unit of the ledger's currency (1 for JPY), for the per-day figure. */
  unit = 100,
): CategorySpend<T>[] {
  const { from, to } = monthRange(monthKey);
  const acc = new Map<string, { spent: number; count: number }>();
  for (const r of rows) {
    if (r.date < from || r.date > to) continue;
    const cur = acc.get(r.categoryId) ?? { spent: 0, count: 0 };
    cur.spent += r.amountMinor;
    cur.count += 1;
    acc.set(r.categoryId, cur);
  }
  return categories
    .map((category) => {
      const { spent, count } = acc.get(category.id) ?? { spent: 0, count: 0 };
      const status = category.monthlyBudgetMinor ? budgetStatus(category.monthlyBudgetMinor, spent, monthKey, today, unit) : null;
      return { category, spent, count, status };
    })
    .sort((a, b) => {
      const ao = a.status?.pace === "over" ? 1 : 0;
      const bo = b.status?.pace === "over" ? 1 : 0;
      return bo - ao || b.spent - a.spent;
    });
}

