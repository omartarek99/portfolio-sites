/** Locale-aware formatting. Digits are 0-9 in both languages. */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

export function useFmt() {
  const { i18n, t } = useTranslation('common');
  const ar = i18n.language === 'ar';
  const loc = ar ? 'ar-QA-u-nu-latn' : 'en-GB';

  return useMemo(() => {
    const num = (n: number) => new Intl.NumberFormat(loc).format(n);
    const date = (iso: string) => new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' }).format(new Date(iso));
    const dateLong = (iso: string) =>
      new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
    const time = (iso: string) => new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
    const pct = (n: number) => `${Math.round(n)}%`;
    /** "5 min ago" / "yesterday" — falls back to a short date past a week. */
    const ago = (iso: string, now = Date.now()) => {
      const s = (new Date(iso).getTime() - now) / 1000;
      const a = Math.abs(s);
      if (a < 45) return t('state.justNow');
      const [n, unit] = a < 3600 ? ([a / 60, 'm'] as const) : a < 86400 ? ([a / 3600, 'h'] as const) : ([a / 86400, 'd'] as const);
      if (unit === 'd' && n >= 7) return date(iso);
      // Hermes on Android ships no Intl.RelativeTimeFormat (calling it crashed whole screens); use our own strings there.
      if (typeof Intl.RelativeTimeFormat !== 'function') return t(`ago.${unit}`, { n: Math.round(n) });
      const u = ({ m: 'minute', h: 'hour', d: 'day' } as const)[unit];
      return new Intl.RelativeTimeFormat(loc, { numeric: 'auto' }).format(Math.round(s / { m: 60, h: 3600, d: 86400 }[unit]), u);
    };
    /** m:ss for video timestamps */
    const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    const bytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
    return { num, date, dateLong, time, pct, ago, clock, bytes, locale: loc };
  }, [loc, t]);
}

export const useIsRTL = () => useTranslation().i18n.language === 'ar';
export type Fmt = ReturnType<typeof useFmt>;
