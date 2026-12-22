import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import i18next from 'i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { bootI18n } from '@/i18n';
import { usePrefs } from '@/lib/prefs';
import { ThemeProvider } from '@/theme';
import HomeScreen from './HomeScreen';
import ContactScreen from '@/features/contact/ContactScreen';
import AboutScreen from '@/features/about/AboutScreen';
import PricingScreen from '@/features/pricing/PricingScreen';
import ServicesScreen from '@/features/services/ServicesScreen';
import ServiceDetailScreen from '@/features/services/ServiceDetailScreen';

jest.mock('react-native-reanimated', () => require('@/ui/reanimated.mock'));
jest.mock('@shopify/flash-list', () => {
  const { View } = require('react-native');
  return {
    FlashList: ({ data, renderItem }: { data: unknown[]; renderItem: (i: { item: unknown; index: number }) => ReactNode }) => (
      <View>{data.map((item, index) => <View key={index}>{renderItem({ item, index })}</View>)}</View>
    ),
  };
});
jest.mock('react-native-pager-view', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: ({ children }: { children: ReactNode }) => <View>{children}</View> };
});
const mockSlug = { current: 'website' as string | undefined };
const mockRouter = { push: jest.fn(), navigate: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  useScrollToTop: () => {},
  useRouter: () => mockRouter,
  useFocusEffect: jest.fn(),
  useLocalSearchParams: () => ({ slug: mockSlug.current }),
  Stack: { Screen: () => null },
}));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const Wrap = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <ThemeProvider>{children}</ThemeProvider>
  </SafeAreaProvider>
);

// The first render compiles every screen, which can pass Jest's 5 s default on a CI runner.
jest.setTimeout(30_000);

const missing: string[] = [];
beforeAll(() => {
  usePrefs.setState({ lang: 'en', mode: 'dark', onboarded: true });
  bootI18n();
  i18next.options.saveMissing = true; // makes i18next report every key a screen asks for that the active language lacks
  i18next.on('missingKey', (lngs, ns, key) => missing.push(`${lngs.join()}:${ns}:${key}`));
});

const screens = { Home: HomeScreen, Services: ServicesScreen, Contact: ContactScreen, About: AboutScreen, Pricing: PricingScreen, Detail: ServiceDetailScreen };

describe.each(['en', 'ar'])('screens render in %s', (lang) => {
  beforeAll(async () => {
    await act(async () => void (await i18next.changeLanguage(lang)));
  });
  it.each(Object.entries(screens))('%s', async (_name, Screen) => {
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await render(<Screen />, { wrapper: Wrap });
    expect(missing).toEqual([]);
    expect(errors.mock.calls.map((c) => String(c[0]).slice(0, 200))).toEqual([]);
    errors.mockRestore();
    warn.mockRestore();
  });
});

it('unknown service slug → not found state', async () => {
  mockSlug.current = 'nope';
  await act(async () => void (await i18next.changeLanguage('en')));
  await render(<ServiceDetailScreen />, { wrapper: Wrap });
  expect(screen.getByText('Service not found')).toBeOnTheScreen();
  mockSlug.current = 'website';
});

describe('Services terminal', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await act(async () => void (await i18next.changeLanguage('en')));
  });

  it('a showcase chip types its answer out', async () => {
    await render(<ServicesScreen />, { wrapper: Wrap });
    await fireEvent.press(screen.getByRole('button', { name: 'Run command whoami' }));
    expect(await screen.findByText('The Vizo team: websites, web apps, videos and presentations.')).toBeOnTheScreen();
  });

  it('contact opens the Contact tab, hire opens the request form, unknown is "command not found"', async () => {
    await render(<ServicesScreen />, { wrapper: Wrap });
    await fireEvent.press(screen.getByRole('button', { name: 'Run command contact' }));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/(tabs)/contact');
    await fireEvent.press(screen.getByRole('button', { name: 'Run command hire' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/request');
    const input = screen.getByLabelText('Type a command');
    await fireEvent.changeText(input, 'sudo');
    await fireEvent(input, 'submitEditing');
    expect(await screen.findByText('command not found: sudo')).toBeOnTheScreen();
  });
});
