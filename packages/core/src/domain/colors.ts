/**
 * Colour maths for member colours, pure so the web and the mobile app pick the same ink.
 * No DOM or Node APIs: this runs in React Native too.
 */

/** "#abc", "#aabbcc" or "#aabbccdd" → [r, g, b] (0–255); null for anything else. */
function parseHex(hex: string): [number, number, number] | null {
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map((c) => c + c).join("");
  else if (h.length === 8) h = h.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG 2.x relative luminance of an sRGB colour (0 = black, 1 = white). */
export function relativeLuminance([r, g, b]: [number, number, number]) {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Candidate inks, in order of preference. */
const INKS = [
  { color: "#ffffff", lum: 1 },
  { color: "#111111", lum: relativeLuminance([17, 17, 17]) },
  { color: "#000000", lum: 0 },
];

/**
 * Text colour for initials on a member colour: the first ink (white, then near-black, then
 * black) that reaches WCAG AA 4.5:1 on the fill — or, for a fill where none does, whichever
 * contrasts most. Blue #2a78d6 → black (4.8:1; white is 4.4:1), orange/aqua/magenta/yellow/red
 * → #111, green and violet → white.
 */
export function inkOn(hex: string) {
  const rgb = parseHex(hex);
  if (!rgb) return "#ffffff";
  const bg = relativeLuminance(rgb);
  const scored = INKS.map((ink) => ({ ...ink, ratio: contrast(bg, ink.lum) }));
  return (scored.find((ink) => ink.ratio >= 4.5) ?? scored.reduce((a, b) => (b.ratio > a.ratio ? b : a))).color;
}
