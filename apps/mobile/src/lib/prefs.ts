/** Device preferences: language, theme, digits, onboarding. Persisted; `hydrated` gates the splash screen. */
import { getLocales } from 'expo-localization';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale } from '@vizo/shared';
import { jsonStorage } from './storage';

export type ThemeMode = 'system' | 'light' | 'dark';
export type Digits = 'western' | 'arabic';

interface PrefsState {
  /** null until the user picks one on the language screen */
  lang: Locale | null;
  mode: ThemeMode;
  digits: Digits;
  onboarded: boolean;
  hydrated: boolean;
  set: (p: Partial<Pick<PrefsState, 'lang' | 'mode' | 'digits' | 'onboarded'>>) => void;
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      lang: null,
      mode: 'system',
      digits: 'western',
      onboarded: false,
      hydrated: false,
      set: (p) => set(p),
    }),
    {
      name: 'vizo.prefs.v1',
      storage: jsonStorage,
      partialize: ({ lang, mode, digits, onboarded }) => ({ lang, mode, digits, onboarded }),
      onRehydrateStorage: () => () => usePrefs.setState({ hydrated: true }),
    },
  ),
);

/** Device language → app language (Arabic only if the device says so). */
export const deviceLocale = (): Locale => (getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'en');

/** Effective language right now (picker pre-selection falls back to the device). */
export const currentLang = (): Locale => usePrefs.getState().lang ?? deviceLocale();
