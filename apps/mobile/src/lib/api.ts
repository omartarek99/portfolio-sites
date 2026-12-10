/** The one VizoApi for the app: real HTTP client when EXPO_PUBLIC_API_URL is set, otherwise the offline demo. */
import { createHttpApi, type VizoApi } from '@vizo/shared';
import { createDemoApi } from './demoApi';
import { currentLang } from './prefs';
import { getToken, session } from './session';

// Must be read as a literal `process.env.EXPO_PUBLIC_*` so Metro inlines it.
const API_URL = process.env.EXPO_PUBLIC_API_URL;

export const isDemo = !API_URL;

let api: VizoApi | undefined;

/** Non-hook accessor (outbox handlers, event callbacks). Created lazily so the demo picks the hydrated language. */
export function getApi(): VizoApi {
  if (!api) {
    // Fail closed: never send a bearer token over cleartext in a release build.
    if (API_URL && !__DEV__ && !/^https:\/\//i.test(API_URL)) throw new Error('EXPO_PUBLIC_API_URL must be https');
    api = API_URL
      ? createHttpApi({ baseUrl: API_URL, getToken, onUnauthorized: (id) => void session.dropToken(id) })
      : createDemoApi(currentLang());
  }
  return api;
}

export const useApi = (): VizoApi => getApi();
