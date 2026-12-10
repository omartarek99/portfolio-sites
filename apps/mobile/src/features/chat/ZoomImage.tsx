/**
 * Pinch-zoom / pan image with numbered pins. A tap on the image reports the fractional point (pins.ts does the
 * maths, also on the UI thread for the markers). The stage is always LTR: pins are image coordinates, not layout.
 * ponytail: zoom is about the view centre, not the pinch focal point → add focal zoom if clients ask for it.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { motion, type FileItem } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Text, Touchable, useReducedMotion } from '@/ui';
import { MAX_ZOOM, clamp, clampPan, fitRect, pinToScreen, tapToPin, type Point, type Rect, type Size } from './pins';

export interface PinDot {
  n: number;
  x: number;
  y: number;
  label: string;
}

const HIT = 48;
const DOT = 28;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    stage: { flex: 1, overflow: 'hidden', direction: 'ltr', backgroundColor: c.surface },
    marker: { position: 'absolute', top: 0, start: 0, width: HIT, height: HIT },
    hit: { width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' },
    dot: { width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff', backgroundColor: c.fg, elevation: 3 },
    dotOn: { backgroundColor: c.accent, transform: [{ scale: 1.2 }] },
  });

interface Zoom {
  scale: SharedValue<number>;
  tx: SharedValue<number>;
  ty: SharedValue<number>;
}

const Marker = memo(function Marker({ pin, view, rect, z, selected, onPress }: { pin: PinDot; view: Size; rect: Rect; z: Zoom; selected: boolean; onPress: (n: number) => void }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const fmt = useFmt();
  const { scale, tx, ty } = z;
  const f = { x: pin.x, y: pin.y };
  const style = useAnimatedStyle(() => {
    const p = pinToScreen(f, view, rect, scale.value, tx.value, ty.value);
    return { transform: [{ translateX: p.x - HIT / 2 }, { translateY: p.y - HIT / 2 }] };
  });
  return (
    <Animated.View style={[s.marker, style]}>
      <Touchable onPress={() => onPress(pin.n)} accessibilityLabel={pin.label} accessibilityState={{ selected }} style={s.hit}>
        <View style={[s.dot, selected && s.dotOn]}>
          <Text variant="xs" color={selected ? c.onAccent : c.bg} maxFontSizeMultiplier={1.2}>
            {fmt.num(pin.n)}
          </Text>
        </View>
      </Touchable>
    </Animated.View>
  );
});

export interface ZoomImageProps {
  file: FileItem;
  pins: PinDot[];
  selected: number | null;
  onSelect: (n: number) => void;
  onDrop: (p: Point) => void;
  /** bump to animate back to zoom 1 */
  resetKey: number;
}

export function ZoomImage({ file, pins, selected, onSelect, onDrop, resetKey }: ZoomImageProps) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation('chat');
  const reduce = useReducedMotion();
  const [view, setView] = useState<Size>({ w: 0, h: 0 });
  const [nat, setNat] = useState<Size>({ w: 0, h: 0 });
  const rect = fitRect(view, nat);
  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const start = useSharedValue({ scale: 1, tx: 0, ty: 0 });
  const dims = useSharedValue({ vw: 0, vh: 0, rw: 0, rh: 0 });
  useEffect(() => {
    dims.value = { vw: view.w, vh: view.h, rw: rect.w, rh: rect.h };
  }, [dims, view.w, view.h, rect.w, rect.h]);

  const [lastReset, setLastReset] = useState(resetKey);
  if (lastReset !== resetKey) {
    setLastReset(resetKey);
    const d = reduce ? 0 : motion.base;
    scale.value = withTiming(1, { duration: d });
    tx.value = withTiming(0, { duration: d });
    ty.value = withTiming(0, { duration: d });
  }

  const pinch = usePinchGesture({
    onActivate: () => {
      'worklet';
      start.value = { scale: scale.value, tx: tx.value, ty: ty.value };
    },
    onUpdate: (e) => {
      'worklet';
      const d = dims.value;
      scale.value = clamp(start.value.scale * e.scale, 1, MAX_ZOOM);
      tx.value = clampPan(tx.value, scale.value, d.vw, d.rw);
      ty.value = clampPan(ty.value, scale.value, d.vh, d.rh);
    },
  });
  const pan = usePanGesture({
    onActivate: () => {
      'worklet';
      start.value = { scale: scale.value, tx: tx.value, ty: ty.value };
    },
    onUpdate: (e) => {
      'worklet';
      const d = dims.value;
      tx.value = clampPan(start.value.tx + e.translationX, scale.value, d.vw, d.rw);
      ty.value = clampPan(start.value.ty + e.translationY, scale.value, d.vh, d.rh);
    },
  });
  const tap = useTapGesture({
    runOnJS: true,
    onActivate: (e) => {
      const p = tapToPin({ x: e.x, y: e.y }, view, rect, scale.value, tx.value, ty.value);
      if (p) onDrop(p);
    },
  });
  const gesture = useSimultaneousGestures(pinch, pan, tap);

  const img = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }] }));
  const z = useMemo(() => ({ scale, tx, ty }), [scale, tx, ty]);

  return (
    <View style={s.stage} onLayout={(e: LayoutChangeEvent) => setView({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <GestureDetector gesture={gesture}>
        <Animated.View
          style={[StyleSheet.absoluteFill, img]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('file.imageA11y', { name: file.name })}
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={(e) => e.nativeEvent.actionName === 'activate' && onDrop({ x: 0.5, y: 0.5 })}
        >
          <Image
            source={{ uri: file.url }}
            placeholder={file.thumbUrl ? { uri: file.thumbUrl } : undefined}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            transition={150}
            recyclingKey={file.id}
            onLoad={(e) => setNat({ w: e.source.width, h: e.source.height })}
            accessibilityIgnoresInvertColors
          />
        </Animated.View>
      </GestureDetector>
      {nat.w && view.w
        ? pins.map((p) => <Marker key={p.n} pin={p} view={view} rect={rect} z={z} selected={selected === p.n} onPress={onSelect} />)
        : null}
    </View>
  );
}
