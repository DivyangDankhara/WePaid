/**
 * Pure aggregation over expense rows. No DB, no dates-from-the-clock —
 * callers pass ranges and "today" so this stays deterministic and testable.
 */
import { lastNMonthKeys, monthKey, monthsElapsed } from "@wepaid/core/domain/dates";
import { splitEqually } from "@wepaid/core/domain/split";

export type ExpenseRow = {
  id: string;
  itemId: string;
  paidByMemberId: string;
  amountMinor: number;
  /** YYYY-MM-DD */
  date: string;
  label: string | null;
  /**
   * Who this expense was actually for. Empty or absent means everyone who was
   * in the household that day — the common case, and what every expense
   * recorded before participants existed means.
   */
  participantIds?: string[] | null;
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

/**
 * Spend per label. Labels are grouped case-insensitively — "Groceries" and
 * "groceries" are one thing, not two bars — and shown in whichever spelling
 * the household used most (new entries already reuse the existing casing, but
 * older rows may not).
 */
export function labelBreakdown(rows: ExpenseRow[], range?: DateRange): LabelTotal[] {
  const acc = new Map<string, { total: number; count: number; spellings: Map<string, number> }>();
  for (const r of filterRange(rows, range)) {
    const label = r.label?.trim() || UNLABELLED;
    const key = label.toLocaleLowerCase();
    const cur = acc.get(key) ?? { total: 0, count: 0, spellings: new Map<string, number>() };
    cur.total += r.amountMinor;
    cur.count += 1;
    cur.spellings.set(label, (cur.spellings.get(label) ?? 0) + 1);
    acc.set(key, cur);
  }
  const grand = [...acc.values()].reduce((s, v) => s + v.total, 0);
  return [...acc.values()]
    .map(({ total, count, spellings }) => {
      // Most-used spelling wins; ties go to the first one seen.
      const [label] = [...spellings.entries()].reduce((best, next) => (next[1] > best[1] ? next : best));
      return { label, total, count, share: grand ? total / grand : 0 };
    })
    .sort((a, b) => b.total - a.total);
}

// --- per member ----------------------------------------------------------------

/** A stretch of membership, as inclusive ISO dates. null `from` = since before anything was recorded; null `to` = still here. */
export type PresencePeriod = { from: string | null; to: string | null };

/**
 * A member's time in the household, as ISO dates. With `periods`, they are
 * present on any date one of them covers (an empty list = never). Without,
 * `joined`/`left` bound a single stretch, and missing dates mean "always".
 */
export type MemberPresence = { id: string; joined?: string | null; left?: string | null; periods?: PresencePeriod[] };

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
 * Presence for a household's members from their membership periods
 * (`startDate`/`endDate`, inclusive). The founders — everyone whose first
 * period starts on the household's earliest date — are also present for
 * anything dated before it: backfilled history (last year's insurance entered
 * on day one) is theirs to share, not nobody's. Who counts as a founder is
 * therefore decided by "member since", which the owner can correct.
 */
export function presenceFromPeriods(
  members: { id: string; periods: { startDate: string; endDate: string | null }[] }[],
): MemberPresence[] {
  const byStart = (a: { startDate: string }, b: { startDate: string }) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0);
  const sorted = members.map((m) => ({ id: m.id, periods: [...m.periods].sort(byStart) }));
  const earliest = sorted
    .map((m) => m.periods[0]?.startDate)
    .filter((d): d is string => !!d)
    .sort()[0];
  return sorted.map((m) => ({
    id: m.id,
    periods: m.periods.map((p, i) => ({ from: i === 0 && p.startDate === earliest ? null : p.startDate, to: p.endDate })),
  }));
}

/**
 * Legacy adapter from a DB member row with no membership periods to MemberPresence.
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

const periodsOf = (m: MemberPresence): PresencePeriod[] => m.periods ?? [{ from: m.joined ?? null, to: m.left ?? null }];

/** Was this member in the household on this date? The day they left still counts. */
export function presentOn(m: MemberPresence, date: string): boolean {
  return periodsOf(m).some((p) => (!p.from || date >= p.from) && (!p.to || date <= p.to));
}

/** Fraction of [from, to] (inclusive) that their periods cover (overlapping periods count once). */
function presenceIn(m: MemberPresence, from: string, to: string): number {
  const f = dayNumber(from);
  const t = dayNumber(to);
  if (t < f) return 1;
  const spans = periodsOf(m)
    .map((p) => [Math.max(f, p.from ? dayNumber(p.from) : f), Math.min(t, p.to ? dayNumber(p.to) : t)] as const)
    .filter(([s, e]) => e >= s)
    .sort((a, b) => a[0] - b[0]);
  let days = 0;
  let covered = f - 1; // the last day already counted
  for (const [s, e] of spans) {
    const start = Math.max(s, covered + 1);
    if (e >= start) {
      days += e - start + 1;
      covered = e;
    }
  }
  return Math.max(0, Math.min(1, days / (t - f + 1)));
}

/**
 * Who has paid what vs. what they owed.
 *
 * Shares are worked out **per expense**, not per period: each expense is split
 * equally between the people it was for. That is the explicit participant list
 * when one was recorded (the three who went out for panipuri), and otherwise
 * everyone who was in the household that day. Two things follow, both
 * deliberate:
 *
 *   - Someone who joined in December owes nothing toward March's insurance —
 *     not a small pro-rated slice of it.
 *   - Every rupee is charged to somebody (the payer, if nobody was a member that
 *     day), so the members' deltas sum to zero.
 *
 * Pass **everyone who was ever a member**, former members included, with
 * their presence ending when they left: a leaver owes their share of what
 * happened while they were there, so their leaving never moves it onto the
 * people who stayed. Payments from ids not in `members` still count toward the
 * total, but nothing is charged to them.
 */
export function memberTotals(
  rows: ExpenseRow[],
  members: (string | MemberPresence)[],
  range?: DateRange,
): MemberTotalsResult {
  const filtered = filterRange(rows, range);
  const total = sumMinor(filtered);
  const list: MemberPresence[] = members.map((m) => (typeof m === "string" ? { id: m } : m));
  const order = new Map(list.map((m, i) => [m.id, i]));

  // Bounds for the presence percentages shown in the UI: the given range, else the span of the data.
  let from = range?.from;
  let to = range?.to;
  if (!from || !to) {
    const dates = filtered.map((r) => r.date).sort();
    from ??= dates[0];
    to ??= dates[dates.length - 1];
  }
  const weights = list.map((m) => (from && to ? presenceIn(m, from, to) : 1));

  const paid = new Map<string, number>(list.map((m) => [m.id, 0]));
  const owed = new Map<string, number>(list.map((m) => [m.id, 0]));
  let anySubset = false;

  for (const r of filtered) {
    if (paid.has(r.paidByMemberId)) paid.set(r.paidByMemberId, paid.get(r.paidByMemberId)! + r.amountMinor);

    const present = list.filter((m) => presentOn(m, r.date)).map((m) => m.id);
    const explicit = r.participantIds?.length ? r.participantIds : null;
    if (explicit && explicit.length < present.length) anySubset = true;

    /**
     * Divide by the roster as it was recorded, then attribute only the shares
     * of people we are listing. Someone leaving later must not retroactively
     * enlarge everyone else's share of a bill they already split — their share
     * is simply unattributed, the same way a departed payer's money still
     * counts toward the total.
     */
    // Nobody was a member that day (a gap between stays): the expense is the payer's own, so it is
    // charged to them and the deltas still sum to zero.
    const roster = (explicit ?? present).length ? (explicit ?? present) : [r.paidByMemberId];
    const rank = (id: string) => order.get(id) ?? Number.MAX_SAFE_INTEGER;
    const ordered = [...roster].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));

    // Integer split, so the parts of every expense add back up to it exactly.
    const parts = splitEqually(r.amountMinor, ordered.length);
    ordered.forEach((id, i) => {
      if (owed.has(id)) owed.set(id, owed.get(id)! + parts[i]);
    });
  }

  const result = list
    .map((m, i) => {
      const p = paid.get(m.id) ?? 0;
      const fairShare = owed.get(m.id) ?? 0;
      return { memberId: m.id, paid: p, fairShare, delta: p - fairShare, share: total ? p / total : 0, presence: weights[i] };
    })
    .sort((a, b) => b.paid - a.paid);

  const charged = result.reduce((s, m) => s + m.fairShare, 0);
  // Someone entirely outside the period (left before it, joined after it) is
  // not part of the average and does not make the split "pro-rated".
  const involved = result.filter((m) => m.presence > 0 || m.paid > 0 || m.fairShare > 0).length;
  return {
    total,
    /** The average share — the reference line the People screen draws. */
    fairShare: involved ? Math.round(charged / involved) : 0,
    prorated: weights.some((w) => w > 0 && w < 1) || anySubset,
    members: result,
  };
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
  /**
   * Months of ownership (≥1): from the earlier of the purchase date and the
   * first expense, to today — or to the last expense if that is later.
   */
  months: number;
  perMonth: number;
  since: string | null;
};

/**
 * What an item has cost overall and per month. The clock starts at the
 * earlier of its purchase date and its first expense, so running costs
 * recorded before the purchase date (the dog's vet bills from before the
 * adoption was entered) are spread over the months they cover, and a purchase
 * date in the future never squeezes everything into "one month".
 */
export function costOfOwnership(
  item: { purchasePriceMinor: number | null; purchaseDate: string | null },
  rows: ExpenseRow[],
  today: string,
): Ownership {
  const running = sumMinor(rows);
  const purchase = item.purchasePriceMinor ?? 0;
  const dates = rows.map((r) => r.date).sort();
  const firstExpense = dates[0] ?? null;
  const lastExpense = dates[dates.length - 1] ?? null;
  const since = [item.purchaseDate, firstExpense].filter((d): d is string => !!d).sort()[0] ?? null;
  const until = lastExpense && lastExpense > today ? lastExpense : today;
  // Elapsed time, not calendar months touched; `months` is reported rounded, the figure uses the fraction.
  const elapsed = since ? monthsElapsed(since, until) : 1;
  const total = purchase + running;
  return { purchase, running, total, months: Math.max(1, Math.round(elapsed)), perMonth: Math.round(total / elapsed), since };
}

/**
 * Whole-number percentages of `values` that add up to exactly 100 (largest remainder), so a list of
 * shares never reads "33% + 33% + 33%". All zeros (or nothing) gives zeros.
 */
export function wholePercents(values: number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((v) => (v / total) * 100);
  const floors = exact.map(Math.floor);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => ({ i, rem: e - floors[i] })).sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i] += 1;
    left -= 1;
  }
  return floors;
}
