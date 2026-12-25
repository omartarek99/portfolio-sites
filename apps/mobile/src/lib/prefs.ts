/** Device preferences: language, theme, onboarding. Persisted; `hydrated` gates the splash screen. */
import { getLocales } from 'expo-localization';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale } from '@vizo/shared';
import { jsonStorage } from './storage';

export type ThemeMode = 'system' | 'light' | 'dark';

interface PrefsState {
  /** null until the user picks one on the language screen */
  lang: Locale | null;
  mode: ThemeMode;
  onboarded: boolean;
  hydrated: boolean;
  set: (p: Partial<Pick<PrefsState, 'lang' | 'mode' | 'onboarded'>>) => void;
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      lang: null,
      mode: 'system',
      onboarded: false,
      hydrated: false,
      set: (p) => set(p),
    }),
    {
      name: 'vizo.prefs.v1',
      storage: jsonStorage,
      partialize: ({ lang, mode, onboarded }) => ({ lang, mode, onboarded }),
      onRehydrateStorage: () => () => usePrefs.setState({ hydrated: true }),
    },
  ),
);

/** The phone's language, only to suggest a card on the first-run language screen. */
export const deviceLocale = (): Locale => (getLocales()[0]?.languageCode === 'ar' ? 'ar' : 'en');

/** Effective language right now: English until the user chooses, as on the website. */
export const currentLang = (): Locale => usePrefs.getState().lang ?? 'en';
