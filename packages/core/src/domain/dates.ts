/** ISO calendar-date helpers. All "dates" in WePaid are YYYY-MM-DD strings. */

const pad = (n: number) => String(n).padStart(2, "0");

/** The zone used when a household has none recorded (every household before time zones existed). */
export const DEFAULT_TIME_ZONE = "Asia/Kolkata";

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * The calendar date of an instant as seen in a time zone. The server may run
 * in UTC (Vercel does), so "today" for a household must come from the
 * household's own zone, not the machine's.
 */
export function dateInZone(instant: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}

/** Today's date — in `timeZone` when given, otherwise on this machine's clock. */
export function todayISO(now = new Date(), timeZone?: string): string {
  return timeZone ? dateInZone(now, timeZone) : toISODate(now);
}

/**
 * Old IANA names that devices still report. Chrome and Edge on Windows say "Asia/Calcutta" for India;
 * storing the current name keeps one household from showing up as two different zones.
 */
const ZONE_ALIASES: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Europe/Kiev": "Europe/Kyiv",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
};

/** The current IANA name for `timeZone` ("Asia/Calcutta" → "Asia/Kolkata"); other names unchanged. */
export function canonicalTimeZone(timeZone: string): string {
  return ZONE_ALIASES[timeZone] ?? timeZone;
}

/** Whether this runtime recognises `timeZone` as an IANA zone name. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** "2026-09-30" + 1 → "2026-10-01". Calendar arithmetic in UTC, so DST can never skip or repeat a day. */
export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/**
 * The latest date anyone may enter: tomorrow on the server's calendar. The
 * extra day lets someone east of the server's time zone enter their "today".
 */
export function latestEntryDateISO(now = new Date()): string {
  return addDaysISO(todayISO(now), 1);
}

/** "2026-09-21" → "2026-09" */
export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function currentMonthKey(now = new Date(), timeZone?: string): string {
  return monthKey(todayISO(now, timeZone));
}

export function startOfYearISO(now = new Date(), timeZone?: string): string {
  return `${todayISO(now, timeZone).slice(0, 4)}-01-01`;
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

/** "2026-09" → true; "2026-13", "2026-9", "abc" → false. */
export function isValidMonthKey(s: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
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

/**
 * "Today", "Yesterday" or a short date. Pass the household's `timeZone` so the
 * server's render and the browser's agree on which day it is.
 */
export function relativeDay(iso: string, now = new Date(), timeZone?: string): string {
  const today = todayISO(now, timeZone);
  if (iso === today) return "Today";
  if (iso === addDaysISO(today, -1)) return "Yesterday";
  return formatDate(iso, now);
}
