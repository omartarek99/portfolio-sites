import { openNow } from './hours';

// Qatar is UTC+3 all year. Dec 6 2026 is a Sunday; the studio is open Sun–Thu 09:00–18:00 Qatar time.
const at = (day: number, hhmm: string) => new Date(`2026-12-${String(day).padStart(2, '0')}T${hhmm}:00Z`);
const SUN = 6, MON = 7, THU = 10, FRI = 11, SAT = 12;

describe('openNow (Asia/Qatar, Sun–Thu 09:00–18:00)', () => {
  it('is open from 09:00 (inclusive) to 18:00 (exclusive) on Sunday–Thursday', () => {
    expect(openNow(at(SUN, '06:00'))).toEqual({ open: true, until: '18:00' }); // 09:00 Qatar
    expect(openNow(at(MON, '10:00'))).toEqual({ open: true, until: '18:00' });
    expect(openNow(at(THU, '14:59'))).toEqual({ open: true, until: '18:00' }); // 17:59 Qatar
    expect(openNow(at(THU, '15:00'))).toEqual({ open: false, day: 0, at: '09:00' }); // 18:00 Qatar
  });

  it('is closed before opening and tells the same day', () => {
    expect(openNow(at(SUN, '05:59'))).toEqual({ open: false, day: 0, at: '09:00' }); // 08:59 Qatar
  });

  it('is closed all Friday and Saturday and wraps to Sunday', () => {
    expect(openNow(at(FRI, '08:00'))).toEqual({ open: false, day: 0, at: '09:00' });
    expect(openNow(at(SAT, '10:00'))).toEqual({ open: false, day: 0, at: '09:00' });
  });

  it('uses Qatar wall-clock time, not UTC', () => {
    expect(openNow(at(THU, '22:00')).open).toBe(false); // still Thursday in UTC, already Friday 01:00 in Qatar
    expect(openNow(at(SAT, '21:30'))).toEqual({ open: false, day: 0, at: '09:00' }); // Sunday 00:30 in Qatar
    expect(openNow(at(SUN, '21:30'))).toEqual({ open: false, day: 1, at: '09:00' }); // Monday 00:30 → opens Monday
  });

  it('supports a window that runs past midnight and wraps the week', () => {
    const night = { tz: 'Asia/Qatar', days: [0], from: '22:00', to: '04:00' };
    expect(openNow(at(SUN, '20:00'), night)).toEqual({ open: true, until: '04:00' }); // Sun 23:00
    expect(openNow(at(MON, '00:30'), night).open).toBe(true); // Mon 03:30, still Sunday's window
    expect(openNow(at(MON, '02:30'), night)).toEqual({ open: false, day: 0, at: '22:00' }); // Mon 05:30
  });
});
