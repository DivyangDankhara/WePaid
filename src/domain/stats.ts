/**
 * Pure aggregation over expense rows. No DB, no dates-from-the-clock —
 * callers pass ranges and "today" so this stays deterministic and testable.
 */
import { lastNMonthKeys, monthKey, monthsBetween } from "@/domain/dates";

export type ExpenseRow = {
  id: string;
  itemId: string;
  paidByMemberId: string;
  amountMinor: number;
  /** YYYY-MM-DD */
  date: string;
  label: string | null;
};

/** Inclusive ISO date bounds; either side optional. */
export type DateRange = { from?: string; to?: string };

export function inRange(date: string, range?: DateRange): boolean {
  if (!range) return true;
  if (range.from && date < range.from) return false;
  if (range.to && date > range.to) return false;
  return true;
}

export function filterRange<T extends { date: string }>(rows: T[], range?: DateRange): T[] {
  return range ? rows.filter((r) => inRange(r.date, range)) : rows;
}

export function sumMinor(rows: Iterable<{ amountMinor: number }>): number {
  let total = 0;
  for (const r of rows) total += r.amountMinor;
  return total;
}

// --- per item ------------------------------------------------------------------

export type ItemTotal = { itemId: string; total: number; count: number; lastDate: string | null };

export function itemTotals(rows: ExpenseRow[], range?: DateRange): Map<string, ItemTotal> {
  const out = new Map<string, ItemTotal>();
  for (const r of filterRange(rows, range)) {
    const cur = out.get(r.itemId) ?? { itemId: r.itemId, total: 0, count: 0, lastDate: null };
    cur.total += r.amountMinor;
    cur.count += 1;
    if (!cur.lastDate || r.date > cur.lastDate) cur.lastDate = r.date;
    out.set(r.itemId, cur);
  }
  return out;
}

/** Items sorted by total desc, each with its share of the grand total (0..1). */
export function rankItems(totals: Map<string, ItemTotal>) {
  const list = [...totals.values()].sort((a, b) => b.total - a.total);
  const grand = list.reduce((s, t) => s + t.total, 0);
  return list.map((t) => ({ ...t, share: grand ? t.total / grand : 0 }));
}

// --- over time -----------------------------------------------------------------

export type MonthPoint = { month: string; total: number; count: number };

/** Zero-filled series for the last `months` months ending at `endMonth` (YYYY-MM). */
export function monthlySeries(rows: ExpenseRow[], months: number, endMonth: string): MonthPoint[] {
  const keys = lastNMonthKeys(months, endMonth);
  const byMonth = new Map<string, MonthPoint>(keys.map((k) => [k, { month: k, total: 0, count: 0 }]));
  for (const r of rows) {
    const p = byMonth.get(monthKey(r.date));
    if (!p) continue;
    p.total += r.amountMinor;
    p.count += 1;
  }
  return keys.map((k) => byMonth.get(k)!);
}

// --- by label ------------------------------------------------------------------

export const UNLABELLED = "Unlabelled";

export type LabelTotal = { label: string; total: number; count: number; share: number };

export function labelBreakdown(rows: ExpenseRow[], range?: DateRange): LabelTotal[] {
  const acc = new Map<string, { total: number; count: number }>();
  for (const r of filterRange(rows, range)) {
    const key = r.label?.trim() || UNLABELLED;
    const cur = acc.get(key) ?? { total: 0, count: 0 };
    cur.total += r.amountMinor;
    cur.count += 1;
    acc.set(key, cur);
  }
  const grand = [...acc.values()].reduce((s, v) => s + v.total, 0);
  return [...acc.entries()]
    .map(([label, v]) => ({ label, ...v, share: grand ? v.total / grand : 0 }))
    .sort((a, b) => b.total - a.total);
}

// --- per member ----------------------------------------------------------------

/** A member's time in the household, as ISO dates. Missing dates mean "always". */
export type MemberPresence = { id: string; joined?: string | null; left?: string | null };

const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Earliest date each member paid for anything. */
export function firstPaidDates(rows: ExpenseRow[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of rows) {
    const cur = out.get(r.paidByMemberId);
    if (!cur || r.date < cur) out.set(r.paidByMemberId, r.date);
  }
  return out;
}

/**
 * Adapter from a DB member row to MemberPresence.
 * - Founders (joined the day the household was created) are treated as always
 *   present, so backfilling last year's expenses doesn't make them "new".
 * - Everyone else is present from their join date, or from their first
 *   recorded payment if that is earlier — if you paid for it, you were there.
 */
export function presenceOf(
  m: { id: string; joinedAt: Date; leftAt: Date | null },
  ctx: { householdCreatedAt: Date; firstPaid?: Map<string, string> },
): MemberPresence {
  const joined = isoOf(m.joinedAt);
  const founder = joined === isoOf(ctx.householdCreatedAt);
  const first = ctx.firstPaid?.get(m.id);
  return {
    id: m.id,
    joined: founder ? null : first && first < joined ? first : joined,
    left: m.leftAt ? isoOf(m.leftAt) : null,
  };
}

export type MemberTotal = {
  memberId: string;
  paid: number;
  /** This member's share of the total, pro-rated by their time in the period. */
  fairShare: number;
  /** paid − fairShare. Positive = has put in more than their share. */
  delta: number;
  share: number;
  /** 0..1 fraction of the period they were a member. */
  presence: number;
};

export type MemberTotalsResult = {
  total: number;
  /** The share of a member present for the whole period. */
  fairShare: number;
  /** True when at least one member was only present for part of the period. */
  prorated: boolean;
  members: MemberTotal[];
};

function dayNumber(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Fraction of [from, to] (inclusive) that [joined, left] overlaps. */
function presenceIn(m: MemberPresence, from: string, to: string): number {
  const f = dayNumber(from);
  const t = dayNumber(to);
  if (t < f) return 1;
  const start = Math.max(f, m.joined ? dayNumber(m.joined) : f);
  const end = Math.min(t, m.left ? dayNumber(m.left) : t);
  return Math.max(0, Math.min(1, (end - start + 1) / (t - f + 1)));
}

/**
 * Who has paid what vs. their share of the period's spend.
 * Shares are equal, weighted by how much of the period each member was around
 * for — someone who joined last week does not owe a share of January's insurance.
 * Payments from members not in the list still count toward the total.
 */
export function memberTotals(
  rows: ExpenseRow[],
  members: (string | MemberPresence)[],
  range?: DateRange,
): MemberTotalsResult {
  const filtered = filterRange(rows, range);
  const total = sumMinor(filtered);
  const list: MemberPresence[] = members.map((m) => (typeof m === "string" ? { id: m } : m));

  // Bounds for pro-rating: the given range, else the span of the data.
  let from = range?.from;
  let to = range?.to;
  if (!from || !to) {
    const dates = filtered.map((r) => r.date).sort();
    from ??= dates[0];
    to ??= dates[dates.length - 1];
  }
  const weights = list.map((m) => (from && to ? presenceIn(m, from, to) : 1));
  const weightSum = weights.reduce((s, w) => s + w, 0);
  const prorated = weights.some((w) => w < 1);

  const paid = new Map<string, number>(list.map((m) => [m.id, 0]));
  for (const r of filtered) {
    if (paid.has(r.paidByMemberId)) paid.set(r.paidByMemberId, paid.get(r.paidByMemberId)! + r.amountMinor);
  }
  const shareFor = (w: number) => (weightSum ? Math.round((total * w) / weightSum) : 0);

  const result = list
    .map((m, i) => {
      const p = paid.get(m.id) ?? 0;
      const fairShare = shareFor(weights[i]);
      return { memberId: m.id, paid: p, fairShare, delta: p - fairShare, share: total ? p / total : 0, presence: weights[i] };
    })
    .sort((a, b) => b.paid - a.paid);

  return { total, fairShare: shareFor(1), prorated, members: result };
}

// --- item × member -------------------------------------------------------------

export type Matrix = {
  /** itemId → memberId → total */
  cells: Map<string, Map<string, number>>;
  itemTotals: Map<string, number>;
  memberTotals: Map<string, number>;
  grand: number;
  max: number;
};

export function itemMemberMatrix(rows: ExpenseRow[], range?: DateRange): Matrix {
  const cells = new Map<string, Map<string, number>>();
  const it = new Map<string, number>();
  const mt = new Map<string, number>();
  let grand = 0;
  let max = 0;
  for (const r of filterRange(rows, range)) {
    const row = cells.get(r.itemId) ?? new Map<string, number>();
    const v = (row.get(r.paidByMemberId) ?? 0) + r.amountMinor;
    row.set(r.paidByMemberId, v);
    cells.set(r.itemId, row);
    it.set(r.itemId, (it.get(r.itemId) ?? 0) + r.amountMinor);
    mt.set(r.paidByMemberId, (mt.get(r.paidByMemberId) ?? 0) + r.amountMinor);
    grand += r.amountMinor;
    if (v > max) max = v;
  }
  return { cells, itemTotals: it, memberTotals: mt, grand, max };
}

// --- cost of ownership -----------------------------------------------------------

export type Ownership = {
  purchase: number;
  running: number;
  total: number;
  /** months since purchase (≥1) when purchaseDate known, else since first expense */
  months: number;
  perMonth: number;
  since: string | null;
};

export function costOfOwnership(
  item: { purchasePriceMinor: number | null; purchaseDate: string | null },
  rows: ExpenseRow[],
  today: string,
): Ownership {
  const running = sumMinor(rows);
  const purchase = item.purchasePriceMinor ?? 0;
  const firstExpense = rows.reduce<string | null>((min, r) => (!min || r.date < min ? r.date : min), null);
  const since = item.purchaseDate ?? firstExpense;
  const months = since ? monthsBetween(since, today) : 1;
  const total = purchase + running;
  return { purchase, running, total, months, perMonth: Math.round(total / months), since };
}
