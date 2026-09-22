/** ISO calendar-date helpers. All "dates" in Sharehold are YYYY-MM-DD strings. */

const pad = (n: number) => String(n).padStart(2, "0");

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(now = new Date()): string {
  return toISODate(now);
}

/** "2026-09-21" → "2026-09" */
export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function currentMonthKey(now = new Date()): string {
  return monthKey(toISODate(now));
}

export function startOfMonthISO(now = new Date()): string {
  return `${currentMonthKey(now)}-01`;
}

export function startOfYearISO(now = new Date()): string {
  return `${now.getFullYear()}-01-01`;
}

/** Inclusive date range for a month key: "2026-09" → { from: "2026-09-01", to: "2026-09-30" } */
export function monthRange(key: string): { from: string; to: string } {
  const [y, m] = key.split("-").map(Number);
  const last = new Date(y, m, 0).getDate(); // day 0 of next month = last day of this one
  return { from: `${key}-01`, to: `${key}-${pad(last)}` };
}

/** The last `n` month keys ending at (and including) `endKey`, oldest first. */
export function lastNMonthKeys(n: number, endKey = currentMonthKey()): string[] {
  const [y, m] = endKey.split("-").map(Number);
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    keys.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }
  return keys;
}

export function shiftMonthKey(key: string, delta: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** Whole months between two ISO dates, minimum 1 (so ₹/month never divides by 0). */
export function monthsBetween(fromISO: string, toISO: string): number {
  const [fy, fm] = fromISO.split("-").map(Number);
  const [ty, tm] = toISO.split("-").map(Number);
  return Math.max(1, (ty - fy) * 12 + (tm - fm) + 1);
}

export function isValidISODate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

// --- display -----------------------------------------------------------------

const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const dayYearFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "short" });
const monthYearFmt = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" });
const longMonthYearFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });

function parseLocal(iso: string): Date {
  const [y, m, d = 1] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** "2026-09-21" → "21 Sep" (or "21 Sep 2025" if not the current year). */
export function formatDate(iso: string, now = new Date()): string {
  const d = parseLocal(iso);
  return d.getFullYear() === now.getFullYear() ? dayFmt.format(d) : dayYearFmt.format(d);
}

export function formatDateFull(iso: string): string {
  return dayYearFmt.format(parseLocal(iso));
}

/** "2026-09" → "Sep" or "Sep 2025" if not the current year. */
export function formatMonth(key: string, now = new Date()): string {
  const d = parseLocal(key);
  return d.getFullYear() === now.getFullYear() ? monthFmt.format(d) : monthYearFmt.format(d);
}

export function formatMonthLong(key: string): string {
  return longMonthYearFmt.format(parseLocal(key));
}

export function relativeDay(iso: string, now = new Date()): string {
  const today = todayISO(now);
  if (iso === today) return "Today";
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (iso === toISODate(y)) return "Yesterday";
  return formatDate(iso, now);
}
