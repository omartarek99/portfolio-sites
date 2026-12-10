import { renderHook } from '@testing-library/react-native';
import { bootI18n } from '@/i18n';
import { useFmt } from './format';

beforeAll(() => bootI18n());

// Hermes on Android has no Intl.RelativeTimeFormat; `ago` must not throw there.
test('fmt.ago works without Intl.RelativeTimeFormat', async () => {
  const real = Intl.RelativeTimeFormat;
  // @ts-expect-error simulate Hermes
  delete Intl.RelativeTimeFormat;
  try {
    const { result } = await renderHook(() => useFmt());
    const now = Date.parse('2026-12-10T12:00:00Z');
    expect(result.current.ago('2026-12-10T11:55:00Z', now)).toMatch(/5/);
    expect(result.current.ago('2026-12-10T09:00:00Z', now)).toMatch(/3/);
    expect(result.current.ago('2026-12-10T11:59:50Z', now)).toBeTruthy();
  } finally {
    Object.assign(Intl, { RelativeTimeFormat: real });
  }
});
