import { create } from 'zustand';

/** Who is signed in and whether their data reached Firestore. Kept apart from lib/sync
 *  so screens can read it without loading the Firebase SDK. */
export const useAccount = create<{
  user: { uid: string; name: string; email: string; photo: string } | null;
  status: 'idle' | 'syncing' | 'synced' | 'error';
}>(() => ({ user: null, status: 'idle' }));

export const firebaseConfigured = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY && import.meta.env.VITE_FIREBASE_PROJECT_ID,
);

const KEY = 'dayslip-account';

/** Remembers whether this device is signed in, so the next visit knows if Firebase is needed. */
export function rememberAccount(signedIn: boolean) {
  try {
    localStorage.setItem(KEY, signedIn ? '1' : '0');
  } catch {
    // private mode: Firebase just loads every time
  }
}

/** Whether to load Firebase on start: only for people who have signed in on this device.
 *  Visits from before this flag existed are recognised by Firebase's own sign-in store. */
export async function hadAccount() {
  let v: string | null = null;
  try {
    v = localStorage.getItem(KEY);
  } catch {
    return true;
  }
  if (v) return v === '1';
  try {
    return (await indexedDB.databases()).some((d) => d.name === 'firebaseLocalStorageDb');
  } catch {
    return true;
  }
}
