import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, ToastAndroid, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { motion, space } from '@vizo/shared';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';

export type ToastTone = 'default' | 'success' | 'error';
interface Msg {
  id: number;
  text: string;
  tone: ToastTone;
}

let current: Msg | null = null;
let seq = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();
const subscribe = (cb: () => void) => {
  subs.add(cb);
  return () => void subs.delete(cb);
};
const emit = () => subs.forEach((f) => f());

/**
 * Non-blocking message. Callable from anywhere (hooks, query callbacks). One at a time; a new one replaces the old.
 * Needs <ToastHost/> mounted once at the app root; until then Android falls back to the system toast.
 */
export const toast = {
  show(text: string, opts: { tone?: ToastTone; ms?: number } = {}) {
    if (!subs.size) {
      if (Platform.OS === 'android') ToastAndroid.show(text, ToastAndroid.SHORT);
      return;
    }
    clearTimeout(timer);
    current = { id: ++seq, text, tone: opts.tone ?? 'default' };
    emit();
    AccessibilityInfo.announceForAccessibility(text);
    timer = setTimeout(toast.hide, opts.ms ?? 3500);
  },
  hide() {
    clearTimeout(timer);
    current = null;
    emit();
  },
};

/** Stable handle for components: `const toast = useToast(); toast.show(t('…'), { tone: 'success' })`. */
export const useToast = () => toast;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    host: { position: 'absolute', start: space.lg, end: space.lg, alignItems: 'center' },
    // Inverted like the terminal card: always high-contrast against either theme.
    toast: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 480, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: c.fg, elevation: 8, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
    text: { flexShrink: 1 },
  });

/** Renders the current toast above the tab bar. Mount once, inside ThemeProvider + SafeAreaProvider, as the LAST child of the root layout. */
export function ToastHost() {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const msg = useSyncExternalStore(subscribe, () => current, () => null);
  return (
    <View pointerEvents="none" style={[s.host, { bottom: bottom + 96 }]}>
      {msg ? (
        <Animated.View key={msg.id} entering={FadeInDown.duration(motion.base)} exiting={FadeOut.duration(motion.fast)} style={s.toast} accessibilityLiveRegion="polite">
          {msg.tone === 'default' ? null : <Icon name={msg.tone === 'success' ? 'check-circle' : 'alert'} size={18} color={c.bg} />}
          <Text variant="small" color={c.bg} style={s.text}>
            {msg.text}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );
}
