/** One QueryClient for the app, persisted to AsyncStorage so every screen can render offline from cache. */
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import { isRetryable, threadKey, type ActivityType, type ThreadRef } from '@vizo/shared';
import { kv } from './storage';

const MAX_AGE = 7 * 86_400_000;

/**
 * Query keys. Every key starts with ['p', projectId] so one prefix clears a project
 * (unlink) or refreshes all of it. Lives here (not queries.ts) so session.ts can use it without a cycle.
 */
export const qk = {
  project: (id: string) => ['p', id] as const,
  overview: (id: string) => ['p', id, 'overview'] as const,
  tasks: (id: string) => ['p', id, 'tasks'] as const,
  files: (id: string) => ['p', id, 'files'] as const,
  activity: (id: string, type?: ActivityType) => ['p', id, 'activity', type ?? 'all'] as const,
  /** thread omitted/null = the #general channel */
  messages: (id: string, thread?: ThreadRef | null) => ['p', id, 'messages', threadKey(thread)] as const,
  prefs: (id: string) => ['p', id, 'prefs'] as const,
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: MAX_AGE, // must be ≥ the persister's maxAge or restored entries are collected immediately
      // Only network/5xx/429 are worth retrying; 401/403/404/validation errors will fail the same way again.
      retry: (count, e) => count < 2 && isRetryable(e),
    },
  },
});

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister: createAsyncStoragePersister({ storage: kv, key: 'vizo.rq.v1', throttleTime: 1000 }),
  maxAge: MAX_AGE,
  buster: 'v1', // bump when cached data shapes change
  dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' },
};
