import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { motion } from '@vizo/shared';
import { useReducedMotion } from './motion';

const RISE = 24; // site rises 24–50 px; shorter on a phone
const STAGGER = 60; // site staggers 500 ms steps over 1 s; 60 ms over 300 ms on mobile
const MAX_INDEX = 8; // a long list must not make its tail wait seconds

export interface RevealProps {
  children: ReactNode;
  /** position in the stagger sequence (0 = immediately) */
  index?: number;
  style?: StyleProp<ViewStyle>;
}

/** Entrance: fade + 24px rise, 300 ms, staggered by `index` × 60 ms. Plays once on mount; static under reduce-motion. */
export function Reveal({ children, index = 0, style }: RevealProps) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = reduce ? 1 : withDelay(Math.min(index, MAX_INDEX) * STAGGER, withTiming(1, { duration: motion.slow, easing: Easing.out(Easing.cubic) }));
  }, [reduce, index, p]);
  const a = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: (1 - p.value) * RISE }] }));
  return <Animated.View style={[a, style]}>{children}</Animated.View>;
}
