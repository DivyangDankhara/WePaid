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
  // Intl accepts any letter case ("asia/calcutta"); its resolved name has the proper one.
  let resolved = timeZone;
  try {
    resolved = new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions().timeZone;
  } catch {
    /* not a zone: validation rejects it */
  }
  return ZONE_ALIASES[resolved] ?? resolved;
}

/**
 * Whether `timeZone` is an IANA zone name ("Region/City", or "UTC"). Intl also takes offsets
 * ("+05:30") and abbreviations ("EST"); those are refused: an offset ignores daylight saving, and an
 * abbreviation means different places to different people.
 */
export function isValidTimeZone(timeZone: string): boolean {
  if (timeZone !== "UTC" && !/^[A-Za-z]+(?:\/[A-Za-z0-9_+-]+)+$/.test(timeZone)) return false;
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
 * The latest date anyone may enter: tomorrow in `timeZone` (a household's or a person's ledger).
 * Without a zone, the latest any zone could allow, UTC's today + 2 (UTC+14 is a day ahead): the
 * loose check a schema can make before it knows whose ledger the date is for.
 */
export function latestEntryDateISO(now = new Date(), timeZone?: string): string {
  return timeZone ? addDaysISO(todayISO(now, timeZone), 1) : addDaysISO(todayISO(now, "UTC"), 2);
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

/**
 * Months elapsed between two ISO dates (both days counted), as a fraction, minimum 1, so ₹/month
 * never divides by 0. Elapsed, not calendar months touched: buying on 30 November instead of
 * 1 December no longer doubles the count and halves the monthly figure.
 */
export function monthsElapsed(fromISO: string, toISO: string): number {
  const days = (Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / 86_400_000 + 1;
  return Math.max(1, days / AVERAGE_MONTH_DAYS);
}

/** 365.25 / 12. */
const AVERAGE_MONTH_DAYS = 30.4375;

/** Calendar months touched between two ISO dates, inclusive, minimum 1. */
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

/**
 * Short months from a fixed table, not Intl: en-GB writes September "Sept" among three-letter
 * months, and runtimes (Node, Hermes, browsers) disagree. Same in every app and every year.
 */
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortMonth = (iso: string) => SHORT_MONTHS[Number(iso.slice(5, 7)) - 1];
const longMonthYearFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });

function parseLocal(iso: string): Date {
  const [y, m, d = 1] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** "2026-09-21" → "21 Sep" (or "21 Sep 2025" if not the current year). */
/** The current year where it matters: in `timeZone` when given (a household's), else this runtime's. */
const currentYear = (now: Date, timeZone?: string) => (timeZone ? todayISO(now, timeZone).slice(0, 4) : String(now.getFullYear()));

export function formatDate(iso: string, now = new Date(), timeZone?: string): string {
  const day = `${Number(iso.slice(8, 10))} ${shortMonth(iso)}`;
  return iso.slice(0, 4) === currentYear(now, timeZone) ? day : `${day} ${iso.slice(0, 4)}`;
}

/** "2026-09-21" → "21 Sep 2026", whatever the year. */
export function formatDateFull(iso: string): string {
  return `${Number(iso.slice(8, 10))} ${shortMonth(iso)} ${iso.slice(0, 4)}`;
}

/** "2026-09" → "Sep" or "Sep 2025" if not the current year. */
export function formatMonth(key: string, now = new Date(), timeZone?: string): string {
  return key.slice(0, 4) === currentYear(now, timeZone) ? shortMonth(key) : `${shortMonth(key)} ${key.slice(0, 4)}`;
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
  return formatDate(iso, now, timeZone);
}
