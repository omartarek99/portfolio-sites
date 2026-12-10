/**
 * Theme = palette (dark/light, from the website's tokens) + language-dependent fonts + RTL flag.
 *
 *   const t = useTheme();                 // { name, c, f, lang, rtl, mode }
 *   const s = useStyles(makeStyles);      // define `makeStyles = (t: Theme) => ({ ... })` at MODULE level
 *
 * Fonts: EN = Anton (titles) / Poppins; AR = Almarai (titles) / Noto Sans Arabic — same pairing as the site.
 * Never hard-code colours or font names in components; read them from here.
 */
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { fonts, palettes, type Locale, type Palette, type ThemeName } from '@vizo/shared';
import { usePrefs, type ThemeMode } from '@/lib/prefs';
import { useTranslation } from 'react-i18next';

export interface FontSet {
  title: string;
  heading: string;
  text: string;
  medium: string;
  semibold: string;
  bold: string;
  mono: string;
}

const EN_FONTS: FontSet = {
  title: fonts.title,
  heading: fonts.semibold,
  text: fonts.text,
  medium: fonts.medium,
  semibold: fonts.semibold,
  bold: fonts.bold,
  mono: fonts.mono,
};
const AR_FONTS: FontSet = {
  title: fonts.arTitle,
  heading: fonts.arHeading,
  text: fonts.arText,
  medium: fonts.arMedium,
  semibold: fonts.arSemibold,
  bold: fonts.arSemibold,
  mono: fonts.mono,
};

export interface Theme {
  name: ThemeName;
  c: Palette;
  f: FontSet;
  lang: Locale;
  rtl: boolean;
  mode: ThemeMode;
}

const Ctx = createContext<Theme | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const mode = usePrefs((s) => s.mode);
  const system = useColorScheme();
  const { i18n } = useTranslation();
  const lang: Locale = i18n.language === 'ar' ? 'ar' : 'en';
  const name: ThemeName = mode === 'system' ? (system === 'light' ? 'light' : 'dark') : mode;

  // Site default is dark; `system` follows the device. Root window colour avoids white flashes on overscroll.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palettes[name].bg).catch(() => {});
  }, [name]);

  const value = useMemo<Theme>(
    () => ({ name, c: palettes[name], f: lang === 'ar' ? AR_FONTS : EN_FONTS, lang, rtl: lang === 'ar', mode }),
    [name, lang, mode],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(Ctx);
  if (!t) throw new Error('useTheme must be used inside <ThemeProvider>');
  return t;
}

type Named = Record<string, ViewStyle | TextStyle | ImageStyle>;

/** Memoised StyleSheet per theme+language. Pass a MODULE-LEVEL factory so the memo holds. */
export function useStyles<T extends Named>(factory: (t: Theme) => T): { [K in keyof T]: T[K] } {
  const t = useTheme();
  return useMemo(() => StyleSheet.create(factory(t)) as { [K in keyof T]: T[K] }, [t, factory]);
}
