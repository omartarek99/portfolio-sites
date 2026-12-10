import type { ReactElement, ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import i18next from 'i18next';
import { bootI18n } from '@/i18n';
import { usePrefs } from '@/lib/prefs';
import { ThemeProvider } from '@/theme';
import { Button } from './Button';
import { Chip } from './Chip';
import { Field } from './Field';
import { Icon } from './Icon';
import { TabBar, type TabBarProps } from './TabBar';
import { Terminal } from './Terminal';
import { Text } from './Text';

const Wrap = ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>;
const show = (el: ReactElement) => render(el, { wrapper: Wrap });
const flat = (style: unknown) => StyleSheet.flatten(style as never) as Record<string, unknown>;
const arabic = () => act(async () => void (await i18next.changeLanguage('ar')));

beforeAll(() => {
  usePrefs.setState({ lang: 'en', mode: 'dark' });
  bootI18n();
});
afterEach(() => act(async () => void (await i18next.changeLanguage('en'))));

describe('Button', () => {
  it('disabled blocks presses and is announced as disabled', async () => {
    const onPress = jest.fn();
    await show(<Button onPress={onPress} disabled>Save</Button>);
    const b = screen.getByRole('button', { name: 'Save' });
    expect(b).toBeDisabled();
    await fireEvent.press(b);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('loading is busy + disabled; an enabled button presses', async () => {
    const onPress = jest.fn();
    await show(<Button onPress={onPress} loading>Send</Button>);
    expect(screen.getByRole('button', { name: 'Send' })).toBeBusy();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await screen.unmount();

    await show(<Button onPress={onPress}>Go</Button>);
    await fireEvent.press(screen.getByRole('button', { name: 'Go' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('Chip', () => {
  it('exposes the selected state and toggles on press', async () => {
    const onPress = jest.fn();
    await show(<Chip label="Website" selected onPress={onPress} />);
    expect(screen.getByRole('button', { name: 'Website' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'Website' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    await screen.unmount();

    await show(<Chip label="Video" />);
    expect(screen.getByRole('button', { name: 'Video' })).not.toBeSelected();
  });
});

describe('Terminal', () => {
  it('stays left-to-right in Arabic and submits the trimmed command', async () => {
    await arabic();
    const onSubmit = jest.fn();
    await show(<Terminal entries={[{ cmd: 'help', out: 'contact · hire' }]} onSubmit={onSubmit} />);
    expect(flat(screen.toJSON()?.props.style).direction).toBe('ltr');

    const input = screen.getByLabelText('اكتب أمرًا');
    await fireEvent.changeText(input, '  hire  ');
    await fireEvent(input, 'submitEditing');
    expect(onSubmit).toHaveBeenCalledWith('hire');
    expect(input).toHaveDisplayValue('');
  });

  it('ignores an empty command', async () => {
    const onSubmit = jest.fn();
    await show(<Terminal entries={[]} onSubmit={onSubmit} />);
    const input = screen.getByLabelText('Type a command');
    await fireEvent.changeText(input, '   ');
    await fireEvent(input, 'submitEditing');
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('Field', () => {
  it('shows the optional marker and an error that is part of the accessible name', async () => {
    await show(<Field label="Email" optional error="Enter a valid email" />);
    expect(screen.getByText('(optional)')).toBeOnTheScreen();
    expect(screen.getByText('Enter a valid email')).toBeOnTheScreen();
    expect(screen.getByLabelText('Email, Enter a valid email')).toBeOnTheScreen();
  });
});

describe('theme + RTL', () => {
  it('titles skew/uppercase in English and drop both in Arabic', async () => {
    await show(<Text variant="hero">Hi</Text>);
    const en = flat(screen.getByText('Hi').props.style);
    expect(en).toMatchObject({ fontFamily: 'Anton_400Regular', textTransform: 'uppercase', transform: [{ skewX: '-8deg' }] });
    await screen.unmount();

    await arabic();
    await show(<Text variant="hero">مرحبا</Text>);
    const ar = flat(screen.getByText('مرحبا').props.style);
    expect(ar).toMatchObject({ fontFamily: 'Almarai_800ExtraBold', lineHeight: 62 });
    expect(ar.textTransform).toBeUndefined();
    expect(ar.transform).toBeUndefined();
  });

  it('direction-aware icons mirror in RTL only', async () => {
    await show(<><Icon name="chevron-end" label="next" /><Icon name="home" label="home" /></>);
    expect(flat(screen.getByLabelText('next').props.style).transform).toBeUndefined();
    await screen.unmount();

    await arabic();
    await show(<><Icon name="chevron-end" label="next" /><Icon name="home" label="home" /></>);
    expect(flat(screen.getByLabelText('next').props.style).transform).toEqual([{ scaleX: -1 }]);
    expect(flat(screen.getByLabelText('home').props.style).transform).toBeUndefined();
  });
});

describe('TabBar', () => {
  it('marks the active tab and only navigates to another one', async () => {
    const navigateToTab = jest.fn();
    const routes = [{ key: 'index', name: 'index' }, { key: 'services', name: 'services' }];
    const props = {
      state: { index: 0, routes },
      descriptors: { index: { options: { title: 'Home' } }, services: { options: { title: 'Services' } } },
      emitter: { emit: () => ({ defaultPrevented: false }) },
      navigateToTab,
      insets: { top: 0, bottom: 0, left: 0, right: 0 },
    } as unknown as TabBarProps;
    await show(<TabBar {...props} />);
    expect(screen.getByRole('tab', { name: 'Home' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Services' })).not.toBeSelected();

    await fireEvent.press(screen.getByRole('tab', { name: 'Home' }));
    expect(navigateToTab).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('tab', { name: 'Services' }));
    expect(navigateToTab).toHaveBeenCalledWith('services');
  });
});
