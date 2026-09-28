import { cn } from "cn";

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
function relativeLuminance([r, g, b]: [number, number, number]) {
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

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = [...parts[0]];
  if (parts.length === 1) return first.slice(0, 2).join("").toUpperCase();
  return (first[0] + [...parts[parts.length - 1]][0]).toUpperCase();
}

// Initials scale with the circle; the smallest two stay at 10–11px bold, which with the
// contrast-picked ink reads fine at 20–24px (they always sit next to the person's name).
const sizes = {
  xs: "size-5 text-[10px] tracking-tight",
  sm: "size-6 text-[11px] tracking-tight",
  md: "size-8 text-xs",
  lg: "size-12 text-base",
};

export function MemberAvatar({
  name,
  color,
  size = "md",
  className,
}: {
  name: string;
  color: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full leading-none font-semibold select-none",
        sizes[size],
        className,
      )}
      style={{ backgroundColor: color, color: inkOn(color) }}
    >
      {initials(name)}
    </span>
  );
}
