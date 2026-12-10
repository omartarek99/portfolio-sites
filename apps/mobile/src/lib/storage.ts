/**
 * The single persistence seam. AsyncStorage works in Expo Go, dev builds and web (QA).
 * ponytail: MMKV (sync, faster cold start) is a one-file swap here once a dev build is the norm —
 * replace `kv` and keep the same async surface; nothing else in the app imports AsyncStorage.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage } from 'zustand/middleware';

export const kv = AsyncStorage;
export const jsonStorage = createJSONStorage(() => kv);
