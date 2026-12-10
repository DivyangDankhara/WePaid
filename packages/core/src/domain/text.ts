/**
 * Free text as people type it, made safe to store and compare. Pure, no DOM: shared by the web and
 * the mobile app through the validation schemas.
 */

// Control characters (NUL, escapes…), and format characters (zero-width spaces, bidi overrides,
// the BOM) except the zero-width joiner, which joins emoji like 👨‍👩‍👧. Newlines and tabs are
// handled separately, so notes keep their line breaks.
const CONTROL = /[\p{Cc}]/gu;
const FORMAT_EXCEPT_ZWJ = /(?!‍)\p{Cf}/gu;

/**
 * NFC-normalise and drop invisible characters, so "Café" typed two ways is one label, a name can't
 * hide behind a zero-width space or a right-to-left override, and a NUL can't cut a value short.
 * `multiline` keeps line breaks (notes); elsewhere they become spaces.
 */
export function cleanText(value: string, { multiline = false }: { multiline?: boolean } = {}): string {
  const normalised = value.normalize("NFC").replace(/\r\n?/g, "\n").replace(FORMAT_EXCEPT_ZWJ, "");
  const lines = multiline ? normalised : normalised.replace(/[\n\t]+/g, " ");
  return lines.replace(CONTROL, (c) => (multiline && c === "\n" ? c : multiline && c === "\t" ? " " : ""));
}

/** How two labels or names are compared: case-insensitively for every script, not just ASCII. */
export const foldKey = (value: string) => cleanText(value).trim().toLocaleLowerCase("und");

// One pictograph (with its skin tone, variation selector or ZWJ parts), a flag, or a keycap.
const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[#*0-9]️?⃣)/u;

/** True for a value that starts as an emoji does: letters and digits alone are not icons. */
export const isEmoji = (value: string) => EMOJI.test(value.trim());
