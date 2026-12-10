/**
 * Connectivity. TanStack's onlineManager is the single source of truth: expo-network feeds it, queries pause
 * offline and refetch on reconnect, the outbox flushes on reconnect, and `useOnline()` reads it.
 */
import { focusManager, onlineManager } from '@tanstack/react-query';
import * as Network from 'expo-network';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

/** `undefined` (unknown) counts as online — only an explicit "no" blocks requests. */
const reachable = (s: Network.NetworkState) => s.isConnected !== false && s.isInternetReachable !== false;

/** Call once from AppProviders. Returns a cleanup. */
export function bootNetwork(): () => void {
  onlineManager.setEventListener((setOnline) => {
    let live = false; // a pushed event is newer than the one-off initial read
    const sub = Network.addNetworkStateListener((s) => {
      live = true;
      setOnline(reachable(s));
    });
    Network.getNetworkStateAsync().then((s) => live || setOnline(reachable(s)), () => {});
    return () => sub.remove();
  });
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener('change', (s) => setFocused(s === 'active'));
    return () => sub.remove();
  });
  return () => {
    onlineManager.setEventListener(() => () => {});
    focusManager.setEventListener(() => () => {});
  };
}

const subscribe = (cb: () => void) => onlineManager.subscribe(cb);
const snapshot = () => onlineManager.isOnline();

export const useOnline = (): boolean => useSyncExternalStore(subscribe, snapshot, snapshot);
