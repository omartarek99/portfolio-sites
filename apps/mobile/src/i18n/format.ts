/** Locale-aware formatting. Digits follow the user's setting (Western 0-9 or Arabic-Indic ٠-٩), independent of language. */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Digits } from '@/lib/prefs';
import { usePrefs } from '@/lib/prefs';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const mapDigits = (s: string, digits: Digits) =>
  digits === 'arabic' ? s.replace(/[0-9]/g, (d) => AR_DIGITS[+d]!) : s;

export function useFmt() {
  const { i18n, t } = useTranslation('common');
  const digits = usePrefs((s) => s.digits);
  const ar = i18n.language === 'ar';
  // Intl picks locale data; digits are mapped by us so the setting works even where Hermes lacks the `nu` extension.
  const loc = ar ? 'ar-QA-u-nu-latn' : 'en-GB';

  return useMemo(() => {
    const d = (s: string) => mapDigits(s, digits);
    const num = (n: number) => d(new Intl.NumberFormat(loc).format(n));
    const date = (iso: string) => d(new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' }).format(new Date(iso)));
    const dateLong = (iso: string) =>
      d(new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)));
    const time = (iso: string) => d(new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso)));
    const pct = (n: number) => d(`${Math.round(n)}%`);
    /** "5 min ago" / "yesterday" — falls back to a short date past a week. */
    const ago = (iso: string, now = Date.now()) => {
      const s = (new Date(iso).getTime() - now) / 1000;
      const a = Math.abs(s);
      if (a < 45) return t('state.justNow');
      const [n, unit] = a < 3600 ? ([a / 60, 'm'] as const) : a < 86400 ? ([a / 3600, 'h'] as const) : ([a / 86400, 'd'] as const);
      if (unit === 'd' && n >= 7) return date(iso);
      // Hermes on Android ships no Intl.RelativeTimeFormat (calling it crashed whole screens); use our own strings there.
      if (typeof Intl.RelativeTimeFormat !== 'function') return d(t(`ago.${unit}`, { n: Math.round(n) }));
      const u = ({ m: 'minute', h: 'hour', d: 'day' } as const)[unit];
      return d(new Intl.RelativeTimeFormat(loc, { numeric: 'auto' }).format(Math.round(s / { m: 60, h: 3600, d: 86400 }[unit]), u));
    };
    /** m:ss for video timestamps */
    const clock = (sec: number) => d(`${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`);
    const bytes = (n: number) => d(n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
    return { num, date, dateLong, time, pct, ago, clock, bytes, digits: d, locale: loc };
  }, [loc, digits, t]);
}

export const useIsRTL = () => useTranslation().i18n.language === 'ar';
export type Fmt = ReturnType<typeof useFmt>;
