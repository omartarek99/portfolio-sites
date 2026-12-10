import { useEffect, useState } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { radii } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useOnline } from '@/lib/network';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { useReducedMotion } from './motion';
import { Text } from './Text';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    center: { alignItems: 'center', gap: 12, paddingVertical: 32, paddingHorizontal: 24 },
    well: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border },
    text: { textAlign: 'center' },
    skel: { overflow: 'hidden', backgroundColor: c.surfaceRaised },
    sweep: { position: 'absolute', top: 0, bottom: 0, start: 0 },
    banner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 16, backgroundColor: c.surfaceRaised },
    bannerText: { flex: 1 },
  });

/* ───────────────────────── empty / error ───────────────────────── */

export interface EmptyStateProps {
  icon?: IconName;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({ icon = 'list', title, body, action, style }: EmptyStateProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  return (
    <View style={[s.center, style]}>
      <View style={s.well}>
        <Icon name={icon} size={24} color={c.muted} />
      </View>
      <Text variant="h3" style={s.text}>
        {title}
      </Text>
      {body ? (
        <Text variant="body" muted style={s.text}>
          {body}
        </Text>
      ) : null}
      {action ? (
        <Button variant="secondary" onPress={action.onPress}>
          {action.label}
        </Button>
      ) : null}
    </View>
  );
}

export interface ErrorStateProps {
  /** defaults to common:errors.generic — pass our own i18n string, never raw server text */
  title?: string;
  body?: string;
  onRetry?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function ErrorState({ title, body, onRetry, style }: ErrorStateProps) {
  const { t } = useTranslation();
  return (
    <View accessibilityLiveRegion="polite" style={style}>
      <EmptyState
        icon="alert"
        title={title ?? t('errors.generic')}
        body={body}
        action={onRetry ? { label: t('actions.retry'), onPress: onRetry } : undefined}
      />
    </View>
  );
}

/* ───────────────────────── skeleton ───────────────────────── */

export interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** Placeholder block with a soft light sweep (static under reduce-motion). Hidden from screen readers: mark the container `busy`. */
export function Skeleton({ width, height = 16, radius = radii.btn, style }: SkeletonProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const reduce = useReducedMotion();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (reduce || !w) return;
    x.value = 0;
    x.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.quad) }), -1);
    return () => cancelAnimation(x);
  }, [reduce, w, x]);
  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: -w + x.value * 2 * w }] }));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}
      style={[s.skel, { width, height, borderRadius: radius }, style]}
    >
      {reduce || !w ? null : (
        <Animated.View pointerEvents="none" style={[s.sweep, { width: w }, sweep]}>
          <LinearGradient
            colors={[`${c.fg}00`, `${c.fg}1f`, `${c.fg}00`]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      )}
    </View>
  );
}

/* ───────────────────────── offline ───────────────────────── */

/** Gentle, non-blocking notice. Shows while offline, and "Back online" for 2 s after reconnecting. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const online = useOnline();
  const [back, setBack] = useState(false);
  const wasOffline = useState({ v: false })[0];
  useEffect(() => {
    if (!online) {
      wasOffline.v = true;
      setBack(false);
      return;
    }
    if (!wasOffline.v) return;
    wasOffline.v = false;
    setBack(true);
    const id = setTimeout(() => setBack(false), 2000);
    return () => clearTimeout(id);
  }, [online, wasOffline]);
  if (online && !back) return null;
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={s.banner}>
      <Icon name={online ? 'check-circle' : 'wifi-off'} size={18} color={online ? c.success : c.muted} />
      <Text variant="small" style={s.bannerText}>
        {t(online ? 'state.online' : 'state.offline')}
      </Text>
    </View>
  );
}
