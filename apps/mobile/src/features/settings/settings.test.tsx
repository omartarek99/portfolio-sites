import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApiError, DEMO_CODE } from '@vizo/shared';
import { bootI18n } from '@/i18n';
import { getApi } from '@/lib/api';
import { usePrefs } from '@/lib/prefs';
import { queryClient } from '@/lib/queryClient';
import { session } from '@/lib/session';
import { ThemeProvider } from '@/theme';
import { toast } from '@/ui/Toast';
import SettingsScreen from './SettingsScreen';

jest.mock('react-native-reanimated', () => require('@/ui/reanimated.mock'));
// expo-router's navigator stack is ESM-only; the screen only needs a header slot and a router.
jest.mock('expo-router', () => ({ useScrollToTop: () => {}, Stack: { Screen: () => null }, useRouter: () => ({ push: jest.fn(), navigate: jest.fn() }) }));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const Wrap = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  </SafeAreaProvider>
);

beforeAll(async () => {
  usePrefs.setState({ lang: 'en', mode: 'dark' });
  bootI18n();
  await session.link(await getApi().linkProject(DEMO_CODE));
});

afterAll(() => queryClient.clear()); // 7-day GC timers would keep the worker alive

describe('Settings → notifications', () => {
  it('applies a change at once and rolls it back (with a notice) when saving fails', async () => {
    await render(<SettingsScreen />, { wrapper: Wrap });
    const digest = await screen.findByRole('switch', { name: 'Weekly digest' });
    expect(digest).toBeChecked(); // demo default: digest on

    const setPrefs = jest.spyOn(getApi(), 'setPrefs').mockRejectedValueOnce(new ApiError('offline'));
    const notice = jest.spyOn(toast, 'show');
    await fireEvent.press(digest);
    await waitFor(() => expect(notice).toHaveBeenCalledWith(expect.stringContaining('No connection'), { tone: 'error' }));
    expect(setPrefs).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ digest: false })); // optimistic value was sent
    expect(screen.getByRole('switch', { name: 'Weekly digest' })).toBeChecked(); // rolled back

    await fireEvent.press(screen.getByRole('switch', { name: 'Weekly digest' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Weekly digest' })).not.toBeChecked()); // saved
    await act(async () => {});
  });

  it('shows the linked project and a data-deletion entry', async () => {
    await render(<SettingsScreen />, { wrapper: Wrap });
    expect(screen.getByText('Request data deletion')).toBeOnTheScreen();
    expect(screen.getByText(`Code ${DEMO_CODE}`)).toBeOnTheScreen();
  });
});
