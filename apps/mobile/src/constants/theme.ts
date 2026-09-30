/**
 * WePaid's colours, converted from the web app's tokens (src/ui/web/styles/globals.css, OKLCH → hex)
 * so the phone and the web look like one product. Use these names, never raw colours.
 */
export const Colors = {
  light: {
    background: '#ffffff',
    foreground: '#0a0a0a',
    card: '#ffffff',
    muted: '#f5f5f5',
    mutedForeground: '#696969',
    border: '#e5e5e5',
    input: '#8c8c8c',
    primary: '#171717',
    primaryForeground: '#fafafa',
    brand: '#ef6c22',
    brandSoft: '#ef6c2229',
    brandForeground: '#ffffff',
    positive: '#007f43',
    negative: '#cc272e',
    destructive: '#d00016',
  },
  dark: {
    background: '#0a0a0a',
    foreground: '#fafafa',
    card: '#171717',
    muted: '#262626',
    mutedForeground: '#a1a1a1',
    border: '#ffffff1a',
    input: '#ffffff61',
    primary: '#e5e5e5',
    primaryForeground: '#171717',
    brand: '#f98942',
    brandSoft: '#f9894238',
    brandForeground: '#161616',
    positive: '#59c886',
    negative: '#fd736d',
    destructive: '#ff6467',
  },
} as const;

export type Theme = { [K in keyof typeof Colors.light]: string };

/** The warm panel behind the welcome slides and celebrations: the brand, lit from the top. */
export const HeroGradient = {
  light: ['#f7934f', '#e5602c'],
  dark: ['#c2521f', '#7c2d12'],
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
