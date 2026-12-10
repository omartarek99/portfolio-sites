import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { Touchable } from './Touchable';

/** Content height of the bar (the safe-area inset is added on top). The WhatsApp FAB is positioned from this. */
export const TAB_BAR_HEIGHT = 64;

const ICON: Record<string, IconName> = { index: 'home', services: 'layers', projects: 'board', contact: 'message' };

const makeStyles = ({ c, rtl }: Theme) =>
  StyleSheet.create({
    bar: { flexDirection: 'row', backgroundColor: c.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
    item: { flex: 1, minHeight: TAB_BAR_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 2, paddingTop: 2, paddingHorizontal: 4 },
    indicator: { position: 'absolute', top: 0, start: 16, end: 16, height: 2, borderBottomStartRadius: 2, borderBottomEndRadius: 2 },
    icon: { alignItems: 'center', justifyContent: 'center' },
    badge: { position: 'absolute', top: -6, end: -12 },
    label: { fontSize: 12, lineHeight: rtl ? 19 : 16, textAlign: 'center' },
  });

export interface TabBarProps extends BottomTabBarProps {
  /** extra node per route name (e.g. the unread Badge on "projects") */
  renderBadge?: (routeName: string) => ReactNode;
}

/**
 * Bottom tabs per the site's look: theme bg + hairline top, Poppins 500 label, active = fg + a 2px accent bar on top.
 * Rows use `flexDirection: 'row'`, so the order mirrors in RTL by itself.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets, renderBadge }: TabBarProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  if (useKeyboardOpen()) return null; // keeps KeyboardAvoidingView screens (chat) from over-padding by the bar height
  return (
    <View accessibilityRole="tablist" style={[s.bar, { paddingBottom: insets.bottom }]}>
      {state.routes.map((route, i) => {
        const focused = i === state.index;
        const { options } = descriptors[route.key]!;
        const label = options.title ?? route.name;
        const ink = focused ? c.fg : c.muted;
        const press = () => {
          const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !e.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Touchable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
            accessibilityState={{ selected: focused }}
            onPress={press}
            style={s.item}
          >
            <View style={[s.indicator, focused && { backgroundColor: c.accent }]} />
            <View style={s.icon}>
              <Icon name={ICON[route.name] ?? 'list'} size={24} color={ink} />
              <View style={s.badge}>{renderBadge?.(route.name)}</View>
            </View>
            <Text variant="label" color={ink} maxFontSizeMultiplier={1.2} numberOfLines={1} style={s.label}>
              {label}
            </Text>
          </Touchable>
        );
      })}
    </View>
  );
}

/** Android: hide the bottom bar while the keyboard is up (custom bars don't get tabBarHideOnKeyboard). */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => (show.remove(), hide.remove());
  }, []);
  return open;
}
