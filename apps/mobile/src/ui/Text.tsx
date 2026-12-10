import { Text as RNText, StyleSheet, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { TITLE_SKEW_DEG, type } from '@vizo/shared';
import { useStyles, type Theme } from '@/theme';

export type TextVariant = 'hero' | 'title' | 'h2' | 'h3' | 'body' | 'small' | 'xs' | 'label' | 'mono';

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  muted?: boolean;
  color?: string;
  /** hero/title only: drop the skew (used where a parent applies it, e.g. GradientTitle) */
  flat?: boolean;
}

interface Scale {
  size: number;
  lineHeight: number;
  letterSpacing: number;
}

const makeStyles = (t: Theme) => {
  const { c, f, rtl } = t;
  // Arabic: no tracking (it breaks letter joining) and +18% line-height on running text.
  const ls = (v: Scale) => (rtl ? 0 : v.letterSpacing);
  const lh = (v: Scale) => (rtl ? Math.round(v.lineHeight * type.arScale.lineHeight) : v.lineHeight);
  const run = (v: Scale, fontFamily: string): TextStyle => ({ color: c.fg, fontFamily, fontSize: v.size, lineHeight: lh(v), letterSpacing: ls(v) });
  // Site `.vz-title`: Anton, uppercase, skewX(-8deg). Arabic = Almarai 800, none of that, line-height 1.4.
  const display = (v: Scale): TextStyle => ({
    color: c.fg,
    fontFamily: f.title,
    fontSize: v.size,
    letterSpacing: ls(v),
    ...(rtl
      ? { lineHeight: Math.round(v.size * type.arScale.heroLineHeight) }
      : { lineHeight: v.lineHeight, textTransform: 'uppercase', transform: [{ skewX: `${TITLE_SKEW_DEG}deg` }] }),
  });
  return StyleSheet.create({
    hero: display(type.hero),
    title: display(type.title),
    h2: run(type.h2, f.heading),
    h3: run(type.h3, f.heading),
    body: run(type.body, f.text),
    small: run(type.small, f.text),
    xs: run(type.xs, f.text),
    label: run(type.small, f.medium),
    mono: { color: c.fg, fontFamily: f.mono, fontSize: 14, lineHeight: 22 },
    muted: { color: c.muted },
    flat: { transform: [] },
  });
};

/** Every piece of copy goes through this: theme colours, site type scale, EN/AR fonts, font-scale safe (no fixed heights). */
export function Text({ variant = 'body', muted, color, flat, style, ...p }: TextProps) {
  const s = useStyles(makeStyles);
  const big = variant === 'hero' || variant === 'title';
  return (
    <RNText
      accessibilityRole={big ? 'header' : undefined}
      maxFontSizeMultiplier={big ? 1.5 : undefined}
      {...p}
      style={[s[variant], muted && s.muted, color ? { color } : null, flat && s.flat, style]}
    />
  );
}
