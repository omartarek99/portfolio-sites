import type { ReactNode } from 'react';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { bootI18n } from '@/i18n';
import { flush, useOutboxStore } from '@/lib/outbox';
import { usePrefs } from '@/lib/prefs';
import { ThemeProvider } from '@/theme';
import BriefScreen from './BriefScreen';
import { useBriefDraft } from './draft';
import { useBriefSubs } from './submit';

jest.mock('react-native-reanimated', () => require('@/ui/reanimated.mock'));
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
// expo-router's navigator stack is ESM-only; the screen only needs a router and the search params.
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const Wrap = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider>{children}</ThemeProvider>
  </SafeAreaProvider>
);

beforeAll(() => {
  usePrefs.setState({ lang: 'en', mode: 'dark' });
  bootI18n();
});
beforeEach(() => {
  jest.useFakeTimers();
  mockParams = {};
  mockBack.mockClear();
  onlineManager.setOnline(true);
  useOutboxStore.setState({ jobs: [], failed: [] });
  useBriefSubs.setState({ sent: {}, uploaded: {}, pushAsked: false });
  useBriefDraft.getState().reset();
  useBriefDraft.setState({ hydrated: true });
});
afterEach(() => jest.useRealTimers());

const press = (name: string | RegExp, role: 'button' | 'radio' = 'button') => fireEvent.press(screen.getByRole(role, { name }));
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(200))); // the 150 ms auto-advance

describe('BriefScreen', () => {
  it('pre-selects the service from the route param and walks all five steps, auto-advancing on choices', async () => {
    mockParams = { service: 'video' };
    await render(<BriefScreen />, { wrapper: Wrap });

    expect(screen.getByRole('radio', { name: /^Video/ })).toBeChecked();
    expect(screen.getByRole('progressbar', { name: 'Step 1 of 5, Service, in progress' })).toBeOnTheScreen();
    await press('Next');

    await press('Under 500 QAR');
    await settle();
    expect(screen.getByRole('progressbar', { name: 'Step 3 of 5, Deadline, in progress' })).toBeOnTheScreen();
    await press('Within 2 weeks');
    await settle();
    expect(screen.getByRole('progressbar', { name: 'Step 4 of 5, Details, in progress' })).toBeOnTheScreen();
    expect(screen.getByText('Tip: tap the microphone on your keyboard to dictate.')).toBeOnTheScreen();

    await press('Review');
    expect(screen.getByRole('button', { name: 'Service: Video' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Budget: Under 500 QAR' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Deadline: Within 2 weeks' })).toBeOnTheScreen();
  });

  it('ignores an invalid service param and keeps Next disabled until a choice is made', async () => {
    mockParams = { service: 'admin' };
    await render(<BriefScreen />, { wrapper: Wrap });
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(useBriefDraft.getState().service).toBeNull();
  });

  it('sends online: success screen with the reference code, and the draft is gone', async () => {
    useBriefDraft.getState().set({ service: 'website', budget: 'unsure', deadline: 'flexible' });
    useBriefDraft.getState().go(4);
    await render(<BriefScreen />, { wrapper: Wrap });

    await press('Send brief');
    await act(async () => void (await jest.advanceTimersByTimeAsync(50)));
    expect(await screen.findByText('Brief sent')).toBeOnTheScreen();
    expect(screen.getByText(/^VZ-[A-HJ-NP-Z2-9]{6}$/)).toBeOnTheScreen();
    expect(screen.getByText('What happens next')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue on WhatsApp' })).toBeOnTheScreen();
    expect(screen.getByText("We'll tell you when Omar replies.")).toBeOnTheScreen(); // pre-permission card, nothing asked yet
    expect(useBriefDraft.getState().service).toBeNull();
  });

  it('sends offline: "saved" + Pending chip, then flips to success by itself when the outbox flushes', async () => {
    onlineManager.setOnline(false);
    useBriefDraft.getState().set({ service: 'presentation', budget: '1000-2000', deadline: 'asap' });
    useBriefDraft.getState().go(4);
    await render(<BriefScreen />, { wrapper: Wrap });

    await press('Send brief');
    expect(await screen.findByText("Saved. We'll send it when you're back online.")).toBeOnTheScreen();
    expect(screen.getByText('Pending')).toBeOnTheScreen();
    expect(useBriefDraft.getState().service).toBe('presentation'); // the draft is kept until confirmed

    await act(async () => {
      onlineManager.setOnline(true);
      void flush();
      await jest.advanceTimersByTimeAsync(50);
    });
    expect(await screen.findByText('Brief sent')).toBeOnTheScreen();
    expect(useBriefDraft.getState().service).toBeNull();
  });

  it('asks before discarding a dirty draft on close', async () => {
    useBriefDraft.getState().set({ service: 'website' });
    await render(<BriefScreen />, { wrapper: Wrap });
    await press('Close');
    expect(screen.getByText('Keep your draft?')).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
    await press('Keep draft');
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(useBriefDraft.getState().service).toBe('website');
  });
});
