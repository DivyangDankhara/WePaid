/**
 * Dividing one amount between people, in integer minor units.
 *
 * The only rule that matters: the parts must always add back up to the total.
 * ₹1,000 between three people is 333.34 / 333.33 / 333.33 — never three times
 * 333.33 with a paisa quietly lost, and never three times 333.34 with one
 * invented.
 */

/**
 * Split `total` into `count` parts as evenly as integers allow. The remainder
 * is handed out one unit at a time from the front, so the first participants
 * carry the extra paisa. Deterministic: the same inputs always give the same
 * parts, which keeps a re-render or a re-save from shuffling who pays the odd unit.
 */
export function splitEqually(total: number, count: number): number[] {
  if (!Number.isInteger(total)) throw new RangeError("splitEqually: total must be an integer number of minor units");
  if (!Number.isInteger(count) || count < 0) throw new RangeError("splitEqually: count must be a whole number");
  if (count === 0) return [];
  // Split the size and put the sign back, so a refund (-100 / 3) mirrors +100 / 3 exactly.
  const sign = total < 0 ? -1 : 1;
  const size = Math.abs(total);
  const base = Math.trunc(size / count);
  const remainder = size - base * count;
  return Array.from({ length: count }, (_, i) => sign * (base + (i < remainder ? 1 : 0)) || 0);
}

/** Split `total` between `ids`, keyed by id. Order of `ids` decides who carries the remainder. */
export function splitEquallyBy(total: number, ids: string[]): Record<string, number> {
  if (new Set(ids).size !== ids.length) throw new RangeError("splitEquallyBy: duplicate ids");
  const parts = splitEqually(total, ids.length);
  return Object.fromEntries(ids.map((id, i) => [id, parts[i]]));
}

/**
 * Who carries the odd unit of an equal split: the payer first, then everyone else in a fixed order
 * (by id). Never the order a form happened to send, so saving an unchanged expense again can't move
 * the paisa to someone else, and the form's preview matches what the server stores.
 */
export function remainderOrder(ids: string[], payerId: string): string[] {
  const others = ids.filter((id) => id !== payerId).sort();
  return ids.includes(payerId) ? [payerId, ...others] : others;
}

export type ShareInput = { userId: string; shareMinor: number };

export type ShareCheck =
  | { ok: true }
  | { ok: false; reason: "empty" | "negative" | "mismatch"; difference: number };

/**
 * Validate hand-entered shares against the expense total. `difference` is
 * signed: positive means the shares overshoot the total, negative means they
 * fall short — the form shows it as "₹120 left to assign".
 */
export function checkShares(total: number, shares: ShareInput[]): ShareCheck {
  if (shares.length === 0) return { ok: false, reason: "empty", difference: -total };
  if (shares.some((s) => s.shareMinor < 0)) return { ok: false, reason: "negative", difference: 0 };
  const sum = shares.reduce((acc, s) => acc + s.shareMinor, 0);
  if (sum !== total) return { ok: false, reason: "mismatch", difference: sum - total };
  return { ok: true };
}

/** What one person actually carried: their share of what they did not pay for. */
export function shareOf(shares: ShareInput[], userId: string): number {
  return shares.find((s) => s.userId === userId)?.shareMinor ?? 0;
}
