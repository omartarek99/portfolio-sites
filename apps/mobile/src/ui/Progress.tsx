import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { motion } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useStyles, useTheme, type Theme } from '@/theme';
import { useReducedMotion } from './motion';
import { Text } from './Text';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const clamp = (n: number) => Math.min(100, Math.max(0, Number.isFinite(n) ? n : 0));

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    ring: { alignItems: 'center', justifyContent: 'center' },
    ringText: { position: 'absolute' },
    track: { overflow: 'hidden', borderRadius: 999, backgroundColor: c.surfaceRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border },
    fill: { height: '100%', borderRadius: 999, backgroundColor: c.accent },
  });

/** 0–100 shared value that eases to `value` (≤300 ms) — or jumps there under reduce-motion. */
function useProgress(value: number) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  const v = clamp(value);
  useEffect(() => {
    p.value = reduce ? v : withTiming(v, { duration: motion.slow, easing: Easing.out(Easing.cubic) });
  }, [v, reduce, p]);
  return { p, v };
}

function useProgressA11y(v: number, label?: string) {
  const { t } = useTranslation();
  const fmt = useFmt();
  return {
    accessible: true,
    accessibilityRole: 'progressbar' as const,
    accessibilityLabel: label ?? t('a11y.percentComplete', { pct: fmt.digits(String(Math.round(v))) }),
    accessibilityValue: { min: 0, max: 100, now: Math.round(v) },
  };
}

export interface ProgressRingProps {
  /** 0–100 */
  value: number;
  size?: number;
  stroke?: number;
  /** overrides the spoken label (default "N percent complete") */
  label?: string;
  /** show "NN%" in the middle (default true) */
  showValue?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function ProgressRing({ value, size = 72, stroke = 6, label, showValue = true, style }: ProgressRingProps) {
  const s = useStyles(makeStyles);
  const fmt = useFmt();
  const { p, v } = useProgress(value);
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const props = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - p.value / 100) }));
  const { c } = useTheme();
  const a11y = useProgressA11y(v, label);
  return (
    <View {...a11y} style={[s.ring, { width: size, height: size }, style]}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.border} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={c.accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={C}
          animatedProps={props}
          fill="none"
        />
      </Svg>
      {showValue ? (
        <Text variant="label" maxFontSizeMultiplier={1.2} style={[s.ringText, { fontSize: Math.round(size * 0.24), lineHeight: Math.round(size * 0.32) }]}>
          {fmt.pct(v)}
        </Text>
      ) : null}
    </View>
  );
}

export interface ProgressBarProps {
  /** 0–100 */
  value: number;
  height?: number;
  label?: string;
  style?: StyleProp<ViewStyle>;
}

export function ProgressBar({ value, height = 8, label, style }: ProgressBarProps) {
  const s = useStyles(makeStyles);
  const { p, v } = useProgress(value);
  const a11y = useProgressA11y(v, label);
  const fill = useAnimatedStyle(() => ({ width: `${p.value}%` }));
  return (
    <View {...a11y} style={[s.track, { height }, style]}>
      <Animated.View style={[s.fill, fill]} />
    </View>
  );
}
