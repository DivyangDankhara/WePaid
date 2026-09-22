import { CURRENCIES } from "@/domain/constants";

/** Currencies whose smallest unit is the whole unit (no "paise"). */
const ZERO_DECIMAL = new Set(["JPY", "KRW"]);

export function minorUnitsFor(currency: string) {
  return ZERO_DECIMAL.has(currency) ? 0 : 2;
}

function localeFor(currency: string) {
  return CURRENCIES.find((c) => c.code === currency)?.locale ?? "en";
}

/**
 * Parse user input like "1,500", "₹ 1500.5", " 99 " into integer minor units.
 * Returns null on anything that isn't a plain non-negative decimal number.
 * String arithmetic only — no float rounding surprises.
 */
export function toMinor(input: string, currency = "INR"): number | null {
  const decimals = minorUnitsFor(currency);
  if (/[-−]/.test(input)) return null; // never silently turn "-5" into 5
  const cleaned = input.replace(/[^\d.]/g, "");
  if (!cleaned) return null;
  const match = /^(\d*)(?:\.(\d*))?$/.exec(cleaned);
  if (!match) return null;
  const whole = match[1] || "0";
  const frac = (match[2] ?? "").padEnd(decimals, "0");
  if (frac.length > decimals) return null; // more precision than the currency has
  if (whole === "0" && /^0*$/.test(frac)) return 0;
  return Number(whole) * 10 ** decimals + Number(frac || "0");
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
};

export function formatMoney(minor: number, currency = "INR", opts: FormatMoneyOptions = {}) {
  const { notation = "standard", trimZeros = true, signed = false } = opts;
  const decimals = minorUnitsFor(currency);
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
  return nf.format(value);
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
  const parts = new Intl.NumberFormat(localeFor(currency), { style: "currency", currency }).formatToParts(0);
  return parts.find((p) => p.type === "currency")?.value ?? currency;
}
