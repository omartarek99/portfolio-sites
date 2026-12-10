/**
 * i18n runtime (i18next) + RTL handling.
 * Native: Arabic ⇒ I18nManager.forceRTL + a JS reload (Android requires it). Web (QA only): <html dir>.
 * Always use start/end styles — never left/right — so one stylesheet serves both directions.
 */
import i18next from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { I18nManager, Platform } from 'react-native';
import { NAMESPACES, defaultNS, resources, type Locale } from '@vizo/shared';
import { currentLang, usePrefs } from '@/lib/prefs';

export { useTranslation };

let started = false;

/** Call once, before first render. Returns true when a reload is required to flip layout direction. */
export function bootI18n(): { lang: Locale; needsReload: boolean } {
  const lang = currentLang();
  if (!started) {
    started = true;
    void i18next.use(initReactI18next).init({
      resources,
      lng: lang,
      fallbackLng: 'en',
      ns: [...NAMESPACES],
      defaultNS,
      interpolation: { escapeValue: false },
      returnNull: false,
      initAsync: false, // resources are bundled → synchronous init, no flash of keys
    });
  }
  return { lang, needsReload: syncDirection(lang) };
}

/** Make the layout direction match `lang`. Returns true if a reload is needed (native only). */
export function syncDirection(lang: Locale): boolean {
  const rtl = lang === 'ar';
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.dir = rtl ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
    }
    return false;
  }
  I18nManager.allowRTL(rtl);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.forceRTL(rtl);
    return true;
  }
  return false;
}

/** Change language everywhere. Resolves true when the caller must call `reloadApp()`. */
export async function setLanguage(lang: Locale): Promise<boolean> {
  usePrefs.getState().set({ lang });
  await i18next.changeLanguage(lang);
  return syncDirection(lang);
}

/** Restart the JS bundle so I18nManager's new direction takes effect. */
export async function reloadApp() {
  if (Platform.OS === 'web') return void (typeof location !== 'undefined' && location.reload());
  try {
    const Updates = await import('expo-updates');
    await Updates.reloadAsync();
  } catch {
    const { DevSettings } = await import('react-native');
    DevSettings.reload();
  }
}
