import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Single OS subscription shared by every component (a list of Reveals must not add N listeners). */
let reduced = false;
let started = false;
const subs = new Set<() => void>();

function start() {
  if (started) return;
  started = true;
  const set = (v: boolean) => {
    if (v === reduced) return;
    reduced = v;
    subs.forEach((f) => f());
  };
  AccessibilityInfo.isReduceMotionEnabled().then(set, () => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', set);
}

const subscribe = (cb: () => void) => {
  start();
  subs.add(cb);
  return () => void subs.delete(cb);
};

/** True when the user asked the OS to reduce motion → skip entrances, shimmer, typewriter; keep state changes instant. */
export const useReducedMotion = (): boolean => useSyncExternalStore(subscribe, () => reduced, () => false);
