import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { fonts, motion } from '@vizo/shared';
import { reloadApp, setLanguage, useTranslation } from '@/i18n';
import { usePrefs } from '@/lib/prefs';
import { useStyles, useTheme, type Theme } from '@/theme';
import { useReducedMotion } from './motion';
import { Touchable } from './Touchable';

/** Animate a 0→1 value; instant under reduce-motion. */
function useToggle(on: boolean) {
  const reduce = useReducedMotion();
  const d = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    d.value = reduce ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: motion.slow });
  }, [on, reduce, d]);
  return d;
}

/* ───────────────────────── theme: the site's "sky" switch ───────────────────────── */

const W = 64;
const H = 32;
const KNOB = 24;
const PAD = (H - KNOB) / 2;
const TRAVEL = W - KNOB - PAD * 2;
const NIGHT = '#0f1a3c';
const DAY = '#79c2ff';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    hit: { alignItems: 'center', justifyContent: 'center' },
    sky: { width: W, height: H, borderRadius: H / 2, overflow: 'hidden', borderWidth: 1, borderColor: c.border },
    star: { position: 'absolute', borderRadius: 2, backgroundColor: '#fff' },
    cloud: { position: 'absolute', backgroundColor: '#fff', borderRadius: 6 },
    knob: { position: 'absolute', top: PAD - 1, start: PAD - 1, width: KNOB, height: KNOB, borderRadius: KNOB / 2 },
    disc: { ...StyleSheet.absoluteFill, borderRadius: KNOB / 2 },
    sun: { backgroundColor: '#ffcf3f', shadowColor: '#ffcf3f', shadowOpacity: 0.9, shadowRadius: 6, elevation: 2 },
    moon: { backgroundColor: '#e8ecf5' },
    crater: { position: 'absolute', borderRadius: 3, backgroundColor: '#c3c9de' },
    pill: { width: 56, height: H, borderRadius: H / 2, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', padding: 3 },
    slot: { width: 25, height: 24, alignItems: 'center', justifyContent: 'center' },
    langKnob: { position: 'absolute', top: 3, start: 3, width: 25, height: 24, borderRadius: 12, backgroundColor: c.fg },
    code: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 14, includeFontPadding: false },
  });

const STARS = [
  { top: 7, start: 9, size: 2 },
  { top: 18, start: 15, size: 2 },
  { top: 10, start: 23, size: 3 },
  { top: 21, start: 27, size: 2 },
] as const;

/** Day ↔ night. Tapping sets an explicit light/dark mode (leaves "system"). Label is the action ("Switch to light mode"). */
export function ThemeSwitch() {
  const { t } = useTranslation();
  const th = useTheme();
  const s = useStyles(makeStyles);
  const dark = th.name === 'dark';
  const d = useToggle(dark);
  const dir = th.rtl ? -1 : 1;
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(d.value, [0, 1], [DAY, NIGHT]) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: dir * d.value * TRAVEL }] }));
  const stars = useAnimatedStyle(() => ({ opacity: d.value }));
  const day = useAnimatedStyle(() => ({ opacity: 1 - d.value }));
  const night = useAnimatedStyle(() => ({ opacity: d.value, transform: [{ rotate: `${(1 - d.value) * -40}deg` }] }));
  return (
    <Touchable
      onPress={() => usePrefs.getState().set({ mode: dark ? 'light' : 'dark' })}
      accessibilityLabel={t(dark ? 'a11y.switchToLight' : 'a11y.switchToDark')}
      style={s.hit}
    >
      <Animated.View style={[s.sky, track]}>
        <Animated.View style={[StyleSheet.absoluteFill, stars]}>
          {STARS.map((o) => (
            <View key={o.top} style={[s.star, { top: o.top, start: o.start, width: o.size, height: o.size }]} />
          ))}
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, day]}>
          <View style={[s.cloud, { bottom: 6, end: 6, width: 18, height: 8 }]} />
          <View style={[s.cloud, { bottom: 11, end: 12, width: 10, height: 8 }]} />
        </Animated.View>
        <Animated.View style={[s.knob, knob]}>
          <Animated.View style={[s.disc, s.sun, day]} />
          <Animated.View style={[s.disc, s.moon, night]}>
            <View style={[s.crater, { top: 5, start: 12, width: 6, height: 6 }]} />
            <View style={[s.crater, { top: 14, start: 6, width: 4, height: 4 }]} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Touchable>
  );
}

/* ───────────────────────── language: EN / AR knob ───────────────────────── */

/** Pill with a sliding EN/AR knob. Direction changes need a JS reload on Android; that's handled here. */
export function LangSwitch() {
  const { t } = useTranslation();
  const th = useTheme();
  const s = useStyles(makeStyles);
  const ar = th.lang === 'ar';
  const d = useToggle(ar);
  const busy = useRef(false);
  const dir = th.rtl ? -1 : 1;
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: dir * d.value * 25 }] }));
  const onPress = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (await setLanguage(ar ? 'en' : 'ar')) await reloadApp();
    } finally {
      busy.current = false;
    }
  };
  return (
    <Touchable onPress={() => void onPress()} accessibilityLabel={t(ar ? 'a11y.switchToEnglish' : 'a11y.switchToArabic')} style={s.hit}>
      <View style={s.pill}>
        <Animated.View style={[s.langKnob, knob]} />
        {(['en', 'ar'] as const).map((l) => (
          <View key={l} style={s.slot}>
            <Text style={[s.code, { color: th.lang === l ? th.c.bg : th.c.muted }]} maxFontSizeMultiplier={1} importantForAccessibility="no">
              {l.toUpperCase()}
            </Text>
          </View>
        ))}
      </View>
    </Touchable>
  );
}
