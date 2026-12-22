import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { bootI18n } from '@/i18n';
import { usePrefs } from '@/lib/prefs';
import { ThemeProvider } from '@/theme';
import OnboardingScreen from './OnboardingScreen';

jest.mock('react-native-reanimated', () => require('@/ui/reanimated.mock'));
const mockReplace = jest.fn();
// expo-router's navigator stack is ESM-only; the screen only needs a router.
jest.mock('expo-router', () => ({ useScrollToTop: () => {}, useRouter: () => ({ replace: mockReplace, push: jest.fn() }), Stack: { Screen: () => null } }));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const Wrap = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider>{children}</ThemeProvider>
  </SafeAreaProvider>
);

beforeAll(() => {
  usePrefs.setState({ lang: 'en', mode: 'dark', onboarded: false });
  bootI18n();
});

describe('Onboarding', () => {
  it('asks for a language first, then shows the value screen once one is chosen', async () => {
    await act(async () => usePrefs.setState({ lang: null }));
    await render(<OnboardingScreen />, { wrapper: Wrap });
    expect(screen.getByRole('button', { name: 'English' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'العربية' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Get started' })).toBeNull();

    await act(async () => usePrefs.setState({ lang: 'en' })); // what choosing English does (no reload needed)
    expect(screen.getByRole('button', { name: 'Get started' })).toBeOnTheScreen();
  });

  it('Get started and Skip both finish onboarding and open the tabs', async () => {
    await render(<OnboardingScreen />, { wrapper: Wrap });
    await fireEvent.press(screen.getByRole('button', { name: 'Get started' }));
    expect(usePrefs.getState().onboarded).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');

    usePrefs.setState({ onboarded: false });
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    expect(usePrefs.getState().onboarded).toBe(true);
    expect(mockReplace).toHaveBeenCalledTimes(2);
  });
});
