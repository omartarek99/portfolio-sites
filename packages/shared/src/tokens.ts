/**
 * Design tokens — extracted from the live site (portfolio-site-ten-tau-45.vercel.app)
 * computed styles, Dec 2026. Source of truth for the Android app; keep in sync with the web.
 *
 * Site facts (verified in-browser):
 *  - dark  : --vz-bg #08090d  --vz-fg #fff     --vz-accent #ffcf3f
 *  - light : --vz-bg #f7f8fb  --vz-fg #0b0d14  --vz-accent #2e5bff
 *  - Selected chips/active states are #2e5bff in BOTH themes (observed), so `accent` is blue
 *    always; `highlight` is the site's per-theme --vz-accent (yellow in dark).
 *  - Borders = fg @ 15%, input/card fill = fg @ 3%, muted copy ≈ fg @ 62%.
 *  - Terminal card is INVERTED (white in dark, #0b0d14 in light), radius 20, always LTR.
 *  - Buttons radius 8, padding 10×20, Poppins 500 14. Primary button = fg bg / bg text.
 */

export type ThemeName = 'dark' | 'light';

export interface Palette {
  bg: string;
  fg: string;
  /** selected / primary-interactive blue (same in both themes) */
  accent: string;
  onAccent: string;
  /** the website's per-theme --vz-accent */
  highlight: string;
  danger: string;
  success: string;
  warning: string;
  muted: string; // secondary text
  faint: string; // tertiary text / placeholders
  border: string; // fg @ 15%
  borderStrong: string; // fg @ 26%
  surface: string; // fg @ 3%  (cards, inputs)
  surfaceRaised: string; // fg @ 6%
  overlay: string;
  whatsapp: string;
  terminal: { bg: string; text: string; muted: string; border: string };
  /** hero gradient text: top → bottom */
  heroGradient: [string, string];
  /** soft glow at the bottom of the CTA card */
  glow: string;
}

const hexAlpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

const dark: Palette = {
  bg: '#08090d',
  fg: '#ffffff',
  accent: '#2e5bff',
  onAccent: '#ffffff',
  highlight: '#ffcf3f',
  danger: '#ef4444',
  success: '#22c55e',
  warning: '#ffcf3f',
  muted: hexAlpha('#ffffff', 0.62),
  faint: hexAlpha('#ffffff', 0.42),
  border: hexAlpha('#ffffff', 0.15),
  borderStrong: hexAlpha('#ffffff', 0.26),
  surface: hexAlpha('#ffffff', 0.03),
  surfaceRaised: hexAlpha('#ffffff', 0.06),
  overlay: 'rgba(0,0,0,0.6)',
  whatsapp: '#25d366',
  terminal: { bg: '#ffffff', text: '#08090d', muted: '#57585a', border: '#cecece' },
  heroGradient: ['#ffffff', hexAlpha('#ffffff', 0.55)],
  glow: hexAlpha('#2e5bff', 0.35),
};

const light: Palette = {
  bg: '#f7f8fb',
  fg: '#0b0d14',
  accent: '#2e5bff',
  onAccent: '#ffffff',
  highlight: '#2e5bff',
  danger: '#b91c1c',
  success: '#15803d',
  warning: '#b45309',
  muted: hexAlpha('#0b0d14', 0.62),
  faint: hexAlpha('#0b0d14', 0.42),
  border: hexAlpha('#0b0d14', 0.15),
  borderStrong: hexAlpha('#0b0d14', 0.26),
  surface: hexAlpha('#0b0d14', 0.03),
  surfaceRaised: hexAlpha('#0b0d14', 0.06),
  overlay: 'rgba(11,13,20,0.45)',
  whatsapp: '#25d366',
  terminal: { bg: '#0b0d14', text: '#f7f8fb', muted: '#abadb1', border: '#3a3c42' },
  heroGradient: ['#000000', '#000000'], // site: solid black page titles in light mode
  glow: hexAlpha('#2e5bff', 0.22),
};

export const palettes: Record<ThemeName, Palette> = { dark, light };

/** Font family names exactly as registered by @expo-google-fonts/* */
export const fonts = {
  /** hero/page titles — Anton, uppercase, skewX(-8deg) in EN */
  title: 'Anton_400Regular',
  text: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semibold: 'Poppins_600SemiBold',
  bold: 'Poppins_700Bold',
  /** Arabic: Almarai for headings (800), Noto Sans Arabic for body — same pairing as the site */
  arTitle: 'Almarai_800ExtraBold',
  arHeading: 'Almarai_700Bold',
  arText: 'NotoSansArabic_400Regular',
  arMedium: 'NotoSansArabic_500Medium',
  arSemibold: 'NotoSansArabic_600SemiBold',
  /** codes, terminal, status lines only */
  mono: 'monospace',
} as const;

export const radii = {
  sm: 4,
  label: 7,
  /** buttons, chips, inputs */
  btn: 8,
  md: 12,
  terminal: 20,
  /** cards / panels (site: --radius-panel 24) */
  panel: 24,
  card: 28,
  pill: 999,
} as const;

/** 4-pt scale; page gutter 20 and section rhythm 64 are the site's mobile values */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, gutter: 20, xl: 24, xxl: 32, section: 64 } as const;

/** Mobile type scale (site: h1 Anton ~44, h2 30/36 Poppins 600, body 16/24, small 14/20) */
export const type = {
  hero: { size: 44, lineHeight: 45, letterSpacing: 0.44 },
  title: { size: 40, lineHeight: 42, letterSpacing: 0.4 },
  h2: { size: 30, lineHeight: 36, letterSpacing: -0.75 },
  h3: { size: 20, lineHeight: 28, letterSpacing: -0.2 },
  body: { size: 16, lineHeight: 24, letterSpacing: 0 },
  small: { size: 14, lineHeight: 20, letterSpacing: 0 },
  xs: { size: 12, lineHeight: 16, letterSpacing: 0 },
  /** Arabic gets +10–15% line-height (site: hero 1.4) */
  arScale: { lineHeight: 1.18, heroLineHeight: 1.4 },
} as const;

/** Hero/page titles skew like the site's `.vz-title` (EN only; reset in AR) */
export const TITLE_SKEW_DEG = -8;

/** Motion: ≤300 ms per the plan; respect "reduce motion" */
export const motion = { fast: 150, base: 220, slow: 300 } as const;

/** Min touch target (dp) — Android a11y */
export const TOUCH = 48;
