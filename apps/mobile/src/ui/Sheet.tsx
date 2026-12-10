import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { motion, radii, space } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useStyles, type Theme } from '@/theme';
import { useReducedMotion } from './motion';
import { Text } from './Text';

export interface SheetProps {
  visible: boolean;
  /** called after the close animation (scrim tap, drag down, Android back, or `dismiss`) — the owner flips `visible` */
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

const DRAG_CLOSE = 90; // px dragged down that commits a dismiss
const FLING = 0.8; // px/ms

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: c.overlay },
    sheet: { backgroundColor: c.bg, borderTopStartRadius: radii.card, borderTopEndRadius: radii.card, borderWidth: 1, borderBottomWidth: 0, borderColor: c.border, overflow: 'hidden' },
    grab: { alignItems: 'center', paddingTop: 10, paddingBottom: 6 },
    bar: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.borderStrong },
    title: { paddingHorizontal: space.gutter, paddingBottom: space.sm },
    body: { paddingHorizontal: space.gutter, paddingTop: space.sm, gap: space.md },
  });

/** Bottom sheet: scrim, drag-to-dismiss on the grabber/title, Android back, safe-area padding. Slide is instant under reduce-motion. */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const { t } = useTranslation();
  const s = useStyles(makeStyles);
  const reduce = useReducedMotion();
  const { height } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const y = useSharedValue(height); // sheet translateY: `height` = off-screen
  const [open, setOpen] = useState(visible); // keep mounted while the exit animation runs

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const finish = () => {
    setOpen(false);
    onCloseRef.current();
  };

  const slide = (to: number, then?: () => void) => {
    y.value = withTiming(to, { duration: reduce ? 0 : motion.slow, easing: Easing.out(Easing.cubic) }, (done) => {
      if (done && then) runOnJS(then)();
    });
  };
  const dismiss = () => slide(height, finish);
  // PanResponder is created once, so it calls through a ref to always reach the latest `dismiss`.
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  useEffect(() => {
    if (visible) {
      setOpen(true);
      y.value = height;
      slide(0);
    } else setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animate only when `visible` flips
  }, [visible]);

  const drag = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_e, g) => {
        y.value = Math.max(0, g.dy);
      },
      onPanResponderRelease: (_e, g) => {
        if (g.dy > DRAG_CLOSE || g.vy > FLING) dismissRef.current();
        else y.value = withTiming(0, { duration: motion.fast });
      },
      onPanResponderTerminate: () => {
        y.value = withTiming(0, { duration: motion.fast });
      },
    }),
  ).current;

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - y.value / height) }));

  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      <View style={s.root} accessibilityViewIsModal>
        <Animated.View style={[s.scrim, scrimStyle]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('a11y.close')} onPress={dismiss} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View style={[s.sheet, { maxHeight: height * 0.9 }, sheetStyle]}>
          <View {...drag.panHandlers}>
            <View style={s.grab}>
              <View style={s.bar} />
            </View>
            {title ? (
              <Text variant="h3" accessibilityRole="header" style={s.title}>
                {title}
              </Text>
            ) : null}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.body, { paddingBottom: space.xl + bottom }]}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}
