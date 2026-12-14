/**
 * WePaid's colours, converted from the web app's tokens (src/ui/web/styles/globals.css, OKLCH → hex)
 * so the phone and the web look like one product. Use these names, never raw colours.
 */
export const Colors = {
  light: {
    background: '#faf5f9',
    foreground: '#21192a',
    card: '#ffffff',
    muted: '#f3edf2',
    mutedForeground: '#675b70',
    border: '#e5dce4',
    input: '#938397',
    primary: '#7b2564',
    primaryForeground: '#ffffff',
    // Jamun, the brand: buttons, the selected chip's edge, the logo tile.
    brand: '#9b357f',
    brandSoft: '#9b357f1c',
    // Ink on a brand fill (buttons): white is 6.6:1.
    brandForeground: '#ffffff',
    // Brand-coloured text and tints (links, Show/Hide, tabs, header back): 8.5:1 on white.
    brandText: '#84266c',
    // The logo's mark on its jamun tile.
    brandMark: '#ffffff',
    positive: '#00774b',
    negative: '#c51d28',
    destructive: '#c50516',
  },
  dark: {
    background: '#130b13',
    foreground: '#f7f2f6',
    card: '#1d131d',
    muted: '#291f29',
    mutedForeground: '#b2a6b5',
    border: '#ffffff17',
    input: '#ffffff66',
    primary: '#eaa4d2',
    primaryForeground: '#200f1f',
    brand: '#d98dc9',
    brandSoft: '#d98dc929',
    brandForeground: '#200f1f',
    brandText: '#eaa4d2',
    brandMark: '#200f1f',
    positive: '#5aca94',
    negative: '#fc7a73',
    destructive: '#ff6367',
  },
} as const;

export type Theme = { [K in keyof typeof Colors.light]: string };

/** The khata cover behind the welcome slides and celebrations: jamun, lit from the top (as on the web). */
export const HeroGradient = {
  light: ['#7b2564', '#631c50'],
  dark: ['#631c50', '#3d1031'],
} as const;

/** One soft shadow for anything that floats (cards on the hero, choice cards). */
export const FloatShadow = { boxShadow: '0px 10px 30px rgba(0, 0, 0, 0.14)' } as const;

export const Spacing = {
  one: 4,
  two: 8,
  three: 12,
  four: 16,
  five: 24,
  six: 32,
} as const;

export const Radius = {
  sm: 8,
  md: 10,
  lg: 14,
  pill: 999,
} as const;

/** Minimum touch target (Android's 48dp; iOS asks for 44pt). */
export const TouchTarget = 48;

export const MaxContentWidth = 640;
