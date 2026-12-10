/**
 * Horizontal swipe between board columns. One column is mounted at a time (the parent swaps its data on `onIndex`),
 * so the header scrolls away with the list. The content follows the finger, fades out, and the next column slides in.
 * Direction-aware: in RTL the "next" column is to the left. The SegmentedControl above is the non-gesture path.
 * ponytail: PanResponder + Reanimated instead of PagerView so a single FlashList + header can live inside; if a true
 * peek-at-the-neighbour pager is wanted, swap in react-native-pager-view with one list per page.
 */
import { useRef, type ReactNode } from 'react';
import { PanResponder, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { motion } from '@vizo/shared';
import { useTheme } from '@/theme';
import { useReducedMotion } from '@/ui';

export interface SwipePagerProps {
  index: number;
  count: number;
  onIndex: (i: number) => void;
  children: ReactNode;
}

const FLING = 0.5; // px/ms

export function SwipePager({ index, count, onIndex, children }: SwipePagerProps) {
  const { width } = useWindowDimensions();
  const { rtl } = useTheme();
  const reduce = useReducedMotion();
  const x = useSharedValue(0);
  const o = useSharedValue(1);
  const live = useRef({ index, count, onIndex, rtl, reduce, width });
  live.current = { index, count, onIndex, rtl, reduce, width };

  /** the column a finger-drag of `dx` leads to (finger left = forward in LTR, backward in RTL) */
  const target = (dx: number) => live.current.index + ((dx < 0) !== live.current.rtl ? 1 : -1);
  const exists = (i: number) => i >= 0 && i < live.current.count;

  const arrive = (next: number, dir: number) => {
    live.current.onIndex(next);
    x.value = -dir * live.current.width * 0.25; // enter from the opposite side, still invisible
    x.value = withTiming(0, { duration: motion.base, easing: Easing.out(Easing.cubic) });
    o.value = withTiming(1, { duration: motion.base });
  };
  const back = () => {
    x.value = withTiming(0, { duration: motion.fast });
    o.value = withTiming(1, { duration: motion.fast });
  };

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
      onPanResponderMove: (_e, g) => {
        const drag = exists(target(g.dx)) ? g.dx : g.dx * 0.2; // rubber-band at the ends
        x.value = drag;
        o.value = Math.max(0, 1 - Math.abs(drag) / (live.current.width * 0.8));
      },
      onPanResponderRelease: (_e, g) => {
        const next = target(g.dx);
        const dir = Math.sign(g.dx);
        const far = Math.abs(g.dx) > live.current.width * 0.25 || Math.abs(g.vx) > FLING;
        if (!far || !exists(next)) return back();
        if (live.current.reduce) {
          live.current.onIndex(next);
          x.value = 0;
          o.value = 1;
          return;
        }
        o.value = withTiming(0, { duration: motion.fast });
        x.value = withTiming(dir * live.current.width * 0.5, { duration: motion.fast, easing: Easing.out(Easing.quad) }, (done) => {
          if (done) runOnJS(arrive)(next, dir);
        });
      },
      onPanResponderTerminate: back,
    }),
  ).current;

  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={[styles.fill, style]} {...pan.panHandlers}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
