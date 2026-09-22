/**
 * Budget pacing maths. Pure; callers pass "today" so it stays testable.
 */
import { monthRange } from "@/domain/dates";

/** under = fine · watch = trending to finish over budget · over = already over */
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
  /** What you can spend per remaining day and still land on budget (0 if over or no days left). */
  perDayLeft: number;
  /** Straight-line projection of month-end spend from the pace so far. */
  projected: number;
  pace: Pace;
};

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
  const perDayLeft = b > 0 && daysLeft > 0 && remaining > 0 ? Math.floor(remaining / daysLeft / unit) * unit : 0;

  let pace: Pace = "under";
  if (b > 0 && spent > b) pace = "over";
  else if (b > 0 && projected > b) pace = "watch";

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
      const status = category.monthlyBudgetMinor ? budgetStatus(category.monthlyBudgetMinor, spent, monthKey, today) : null;
      return { category, spent, count, status };
    })
    .sort((a, b) => {
      const ao = a.status?.pace === "over" ? 1 : 0;
      const bo = b.status?.pace === "over" ? 1 : 0;
      return bo - ao || b.spent - a.spent;
    });
}

/** Per-day totals for a month, zero-filled, oldest first. */
export function dailySeries(rows: { amountMinor: number; date: string }[], monthKey: string) {
  const { from, to } = monthRange(monthKey);
  const days = Number(to.slice(-2));
  const out = Array.from({ length: days }, (_, i) => ({ date: `${monthKey}-${String(i + 1).padStart(2, "0")}`, total: 0 }));
  for (const r of rows) {
    if (r.date < from || r.date > to) continue;
    out[Number(r.date.slice(-2)) - 1].total += r.amountMinor;
  }
  return out;
}
