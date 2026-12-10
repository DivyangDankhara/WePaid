import { CURRENCIES } from "@wepaid/core/domain/constants";

/**
 * The largest amount WePaid accepts, in minor units: ₹100 crore / $1bn. Far
 * beyond any household expense, and small enough that sums over millions of
 * rows stay inside JavaScript's safe-integer range and SQLite's 64-bit sum().
 */
export const MAX_AMOUNT_MINOR = 100_000_000_000;

/** Currencies whose smallest unit is the whole unit (no "paise"). */
const ZERO_DECIMAL = new Set(["JPY", "KRW"]);

export function minorUnitsFor(currency: string) {
  return ZERO_DECIMAL.has(currency) ? 0 : 2;
}

function localeFor(currency: string) {
  return CURRENCIES.find((c) => c.code === currency)?.locale ?? "en";
}

/**
 * Currency marks a user may type before or after the number: "₹500", "Rs. 500",
 * "500 INR", "12,50 €". Any supported currency's mark is accepted — the caller's
 * currency decides precision, not the symbol. Longest first so "US$" beats "$".
 */
const CURRENCY_MARKS = [
  ...CURRENCIES.map((c) => c.code),
  "US$", "AU$", "CA$", "SG$", "A$", "C$", "S$", "Rs.", "Rs", "Dhs", "Dh", "د.إ",
  "₹", "₨", "$", "€", "£", "¥", "￥", "円",
].sort((a, b) => b.length - a.length);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const MARKS = CURRENCY_MARKS.map(escapeRe).join("|");
const LEADING_MARK = new RegExp(`^(?:${MARKS})\\s*`, "i");
// No leading `\s*`: with the pattern unanchored at the start, that made a long run of spaces
// quadratic. The mark is stripped first, then the space before it is trimmed.
const TRAILING_MARK = new RegExp(`(?:${MARKS})$`, "i");

/** Longer than any amount anyone types (the cap is 12 digits plus separators, sign and mark). */
export const MAX_AMOUNT_INPUT_LENGTH = 64;

/**
 * Which currencies a typed mark can mean. A code means itself; "$" is any dollar; the rest are the
 * usual local marks. A mark for another currency is refused rather than silently relabelled:
 * "€45" on a rupee expense is not ₹45.
 */
const MARK_CURRENCIES: Record<string, readonly string[]> = {
  ...Object.fromEntries(CURRENCIES.map((c) => [c.code.toLowerCase(), [c.code]])),
  "₹": ["INR"], "₨": ["INR"], "rs.": ["INR"], "rs": ["INR"],
  $: ["USD", "AUD", "CAD", "SGD"], "us$": ["USD"], "au$": ["AUD"], "a$": ["AUD"], "ca$": ["CAD"], "c$": ["CAD"], "sg$": ["SGD"], "s$": ["SGD"],
  "€": ["EUR"], "£": ["GBP"], "¥": ["JPY"], "￥": ["JPY"], "円": ["JPY"],
  "dhs": ["AED"], "dh": ["AED"], "د.إ": ["AED"],
};

/** True for currencies shown with "." grouping and "," decimals (EUR in de-DE: 1.234,56 €). */
function usesCommaDecimal(currency: string) {
  return new Intl.NumberFormat(localeFor(currency)).formatToParts(1.5).find((p) => p.type === "decimal")?.value === ",";
}

/**
 * The only number shapes accepted. `\d` is ASCII-only in JS, so full-width and other-script digits
 * fall through to "format". Each yields [whole, fraction] and says which grouping mark to drop.
 */
type Shape = { re: RegExp; group: string };
const WESTERN: Shape[] = [
  { re: /^(\d*)(?:\.(\d*))?$/, group: "," }, // 1500 · 1500.5 · .5 · 5.
  { re: /^(\d{1,3}(?:,\d{3})+)(?:\.(\d*))?$/, group: "," }, // 150,000.50 (western grouping)
  { re: /^(\d{1,2}(?:,\d{2})+,\d{3})(?:\.(\d*))?$/, group: "," }, // 1,50,000.50 (Indian grouping)
  // 12,50 → 12.50. Unambiguous: a grouping comma is always followed by exactly 3 digits.
  { re: /^(\d+),(\d{1,2})$/, group: "," },
];
/** The European way: 1.234,56 and 45.000. A grouping dot is always followed by exactly 3 digits. */
const DOTTED: Shape[] = [
  { re: /^(\d{1,3}(?:\.\d{3})+)(?:,(\d*))?$/, group: "." },
  { re: /^(\d+),(\d*)$/, group: "." },
];

export type AmountProblem = "empty" | "format" | "negative" | "precision" | "tooLarge" | "currency";
export type ParsedAmount = { ok: true; minor: number } | { ok: false; problem: AmountProblem };

/**
 * Parse user-typed money into integer minor units, or say what is wrong with it.
 * Strict by design: a surrounding currency mark and whitespace are the only
 * decoration removed — "1e3", "12abc34", "10/2" and "100 200" are rejected rather
 * than silently becoming a different amount. String arithmetic only, so no float
 * rounding surprises; anything above MAX_AMOUNT_MINOR is "tooLarge".
 *
 * With a `currency`, the number must be written the way that currency is (EUR also takes
 * 1.234,56) and any mark must be that currency's ("currency" otherwise). Without one (the zod
 * schemas, which run before the ledger's currency is known) any accepted shape and mark pass and
 * the real check happens in the use case.
 */
export function parseMinor(input: string, currency?: string): ParsedAmount {
  const decimals = minorUnitsFor(currency ?? "INR");
  let s = input.trim();
  if (!s) return { ok: false, problem: "empty" };
  if (s.length > MAX_AMOUNT_INPUT_LENGTH) return { ok: false, problem: "format" };

  // A sign may sit either side of a leading mark: "-5", "₹ -1,200", "−₹3".
  const signed = (t: string) => /^[-−]/.test(t);
  let negative = signed(s);
  if (negative) s = s.slice(1).trimStart();
  const leading = LEADING_MARK.exec(s);
  const trailing = leading ? null : TRAILING_MARK.exec(s);
  const mark = (leading ?? trailing)?.[0].trim().toLowerCase() ?? null;
  s = leading ? s.slice(leading[0].length) : trailing ? s.slice(0, trailing.index).trimEnd() : s;
  if (!negative && signed(s)) {
    negative = true;
    s = s.slice(1).trimStart();
  }

  const shapes = currency === undefined ? [...WESTERN, ...DOTTED] : usesCommaDecimal(currency) ? [...DOTTED, ...WESTERN] : WESTERN;
  let firstProblem: AmountProblem | null = null;
  for (const { re, group } of shapes) {
    const match = re.exec(s);
    if (!match || !/\d/.test(s)) continue;
    if (negative) return { ok: false, problem: "negative" }; // never silently turn "-5" into 5
    const whole = match[1].split(group).join("").replace(/^0+/, "");
    const frac = match[2] ?? "";
    let problem: AmountProblem | null = null;
    // 12 whole digits already exceed the cap in every currency — and past ~15 the
    // Number() below would stop being exact.
    if (frac.length > decimals) problem = "precision";
    else if (whole.length > 12) problem = "tooLarge";
    const minor = problem ? 0 : Number(whole || "0") * 10 ** decimals + Number(frac.padEnd(decimals, "0") || "0");
    if (!problem && minor > MAX_AMOUNT_MINOR) problem = "tooLarge";
    if (problem) {
      firstProblem ??= problem;
      continue;
    }
    if (currency !== undefined && mark !== null && !(MARK_CURRENCIES[mark] ?? [currency]).includes(currency)) {
      return { ok: false, problem: "currency" };
    }
    return { ok: true, minor };
  }
  return { ok: false, problem: firstProblem ?? "format" };
}

/**
 * Parse user input like "1,500", "₹ 1500.5", "12,50 €" into integer minor units.
 * Returns null on anything invalid (see `parseMinor` for the reason why).
 */
export function toMinor(input: string, currency = "INR"): number | null {
  const r = parseMinor(input, currency);
  return r.ok ? r.minor : null;
}

export function fromMinor(minor: number, currency = "INR"): number {
  return minor / 10 ** minorUnitsFor(currency);
}

export type FormatMoneyOptions = {
  /** "compact" → ₹1.2L / ₹12k style for tight tiles. */
  notation?: "standard" | "compact";
  /** Hide fraction digits when the value is whole (default true). */
  trimZeros?: boolean;
  /** Prefix with +/− (for deltas). */
  signed?: boolean;
  /** Round to whole units (₹5,919 not ₹5,919.33) — for headlines, tiles and cards. */
  round?: boolean;
};

/**
 * Dollars other than the US dollar print as a bare "$" in their own locales, so a balance in four
 * currencies read "$12.50 · $20 · $5 · $50". These always get a symbol that says which dollar it is;
 * a bare "$" then only ever means US dollars.
 */
const DISTINCT_SYMBOL: Record<string, string> = { AUD: "A$", CAD: "CA$", SGD: "S$" };

function withDistinctSymbol(nf: Intl.NumberFormat, value: number, currency: string): string {
  const symbol = DISTINCT_SYMBOL[currency];
  if (!symbol) return nf.format(value);
  return nf
    .formatToParts(value)
    .map((p) => (p.type === "currency" ? symbol : p.value))
    .join("");
}

/**
 * `minor` rounded to whole units of `currency`, the same way on both sides of zero (-₹2.50 → -₹3,
 * like ₹2.50 → ₹3), and never -0: a small debt rounded to nothing is "₹0", not "-₹0".
 */
export function roundMinor(minor: number, currency: string): number {
  const unit = 10 ** minorUnitsFor(currency);
  return Math.sign(minor) * Math.round(Math.abs(minor) / unit) * unit || 0;
}

export function formatMoney(minor: number, currency = "INR", opts: FormatMoneyOptions = {}) {
  const { notation = "standard", trimZeros = true, signed = false, round = false } = opts;
  const decimals = minorUnitsFor(currency);
  // Rounding never turns money into nothing: $0.05 stays "$0.05", not "$0" (which reads as "nothing spent").
  const tiny = minor !== 0 && Math.abs(minor) < 10 ** decimals;
  minor = round && !tiny ? roundMinor(minor, currency) : minor || 0; // `|| 0` turns -0 into 0
  const value = fromMinor(minor, currency);
  const isWhole = minor % 10 ** decimals === 0;
  const fractionDigits = notation === "compact" ? 1 : trimZeros && isWhole ? 0 : decimals;
  const nf = new Intl.NumberFormat(localeFor(currency), {
    style: "currency",
    currency,
    notation,
    minimumFractionDigits: notation === "compact" ? 0 : fractionDigits,
    maximumFractionDigits: fractionDigits,
    signDisplay: signed ? "exceptZero" : "auto",
  });
  return withDistinctSymbol(nf, value, currency);
}

/** Plain number for inputs: 150050 → "1500.50", 150000 → "1500". */
export function toInputValue(minor: number, currency = "INR") {
  const decimals = minorUnitsFor(currency);
  if (decimals === 0) return String(minor);
  const s = fromMinor(minor, currency).toFixed(decimals);
  return s.replace(/\.?0+$/, "");
}

/** "₹", "$", "€" … for input adornments. */
export function currencySymbol(currency = "INR") {
  if (DISTINCT_SYMBOL[currency]) return DISTINCT_SYMBOL[currency];
  const parts = new Intl.NumberFormat(localeFor(currency), { style: "currency", currency }).formatToParts(0);
  return parts.find((p) => p.type === "currency")?.value ?? currency;
}
