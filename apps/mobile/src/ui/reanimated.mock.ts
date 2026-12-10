/**
 * Minimal Jest stand-in for react-native-reanimated (the official mock needs the native worklets runtime).
 * Use: jest.mock('react-native-reanimated', () => require('@/ui/reanimated.mock'));
 * Animated values are plain `{ value }` objects, timings resolve immediately, animated styles are computed once per render.
 */
import { View } from 'react-native';

const id = <T,>(v: T) => v;
const layout = { duration: () => ({}) };

export default { View, createAnimatedComponent: id };
export const useSharedValue = <T,>(value: T) => ({ value });
export const useAnimatedStyle = <T,>(f: () => T) => f();
export const useAnimatedProps = useAnimatedStyle;
export const withTiming = id;
export const withDelay = (_ms: number, v: unknown) => v;
export const withRepeat = id;
export const cancelAnimation = () => {};
export const runOnJS = id;
export const interpolateColor = (_v: number, _i: number[], out: string[]) => out[0];
export const Easing = { out: id, inOut: id, cubic: 0, quad: 0 };
export const FadeInDown = layout;
export const FadeOut = layout;
