import { HOURS } from '@vizo/shared';

export interface Hours {
  tz: string;
  /** 0 = Sunday … 6 = Saturday: the day each window STARTS on */
  days: readonly number[];
  from: string;
  to: string;
}

export type OpenStatus = { open: true; until: string } | { open: false; day: number; at: string };

const DAY = 1440;
const WEEK = 7 * DAY;
const DAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Minutes since Sunday 00:00 on the wall clock of `tz` (Qatar has no DST, but this stays right for zones that do). */
function weekMinute(now: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return (DAYS[get('weekday')] ?? 0) * DAY + (Number(get('hour')) % 24) * 60 + Number(get('minute'));
}

/**
 * Is the studio open at `now`? Windows start at `from` on each of `days`; a window with `to <= from` runs past midnight.
 * Open → until when. Closed → the weekday + time of the next opening (wraps over the weekend / the end of the week).
 * ASSUMPTION: the hours themselves are placeholders in @vizo/shared HOURS until Omar confirms them.
 */
export function openNow(now: Date = new Date(), hours: Hours = HOURS): OpenStatus {
  const m = weekMinute(now, hours.tz);
  const from = mins(hours.from);
  const length = (mins(hours.to) > from ? mins(hours.to) : mins(hours.to) + DAY) - from;
  const start = (d: number) => d * DAY + from;
  // minutes since each window opened (mod week): inside it when smaller than its length
  if (hours.days.some((d) => (m - start(d) + WEEK) % WEEK < length)) return { open: true, until: hours.to };
  let day = hours.days[0] ?? 0;
  let wait = WEEK;
  for (const d of hours.days) {
    const w = (start(d) - m + WEEK) % WEEK;
    if (w < wait) [wait, day] = [w, d];
  }
  return { open: false, day, at: hours.from };
}

const ref = (day: number, hhmm = '00:00') => new Date(Date.UTC(2000, 0, 2 + day, Number(hhmm.slice(0, 2)), Number(hhmm.slice(3, 5)))); // 2000-01-02 was a Sunday

/** "Sunday" in `locale` (digits are the caller's job: see useFmt().digits). */
export const dayLabel = (day: number, locale: string) =>
  new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(ref(day));

/** "9:00 AM" / "9:00 ص" for an "HH:MM" wall-clock string. */
export const clockLabel = (hhmm: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(ref(0, hhmm));
