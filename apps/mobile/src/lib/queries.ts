/** Read hooks. Persisted to storage (see queryClient) so every screen renders offline from the last good data. */
import { useInfiniteQuery, useQuery, type InfiniteData } from '@tanstack/react-query';
import type { ActivityType, Activity, Message, ThreadRef } from '@vizo/shared';
import { useApi } from './api';
import { qk } from './queryClient';

export { qk };

/** Page sizes (plan §8). Pages are newest-first; the cursor for the next page is the oldest createdAt we hold. */
export const PAGE = { messages: 50, activity: 30 } as const;
export type MessagePages = InfiniteData<Message[], string | undefined>;
export type ActivityPages = InfiniteData<Activity[], string | undefined>;

export const useOverview = (id: string) => {
  const api = useApi();
  return useQuery({ queryKey: qk.overview(id), queryFn: () => api.getOverview(id) });
};

export const useTasks = (id: string) => {
  const api = useApi();
  return useQuery({ queryKey: qk.tasks(id), queryFn: () => api.listTasks(id) });
};

export const useFiles = (id: string) => {
  const api = useApi();
  return useQuery({ queryKey: qk.files(id), queryFn: () => api.listFiles(id) });
};

export const useNotifPrefs = (id: string) => {
  const api = useApi();
  return useQuery({ queryKey: qk.prefs(id), queryFn: () => api.getPrefs(id) });
};

// ponytail: the persisted cache grows with scroll depth (7-day expiry bounds it); add maxPages + a previous-page
// param if chat histories get huge.
export const useMessages = (id: string, thread?: ThreadRef | null) => {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: qk.messages(id, thread),
    queryFn: ({ pageParam }) =>
      api.listMessages(id, { threadKind: thread?.kind, threadId: thread?.id, before: pageParam, limit: PAGE.messages }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.length < PAGE.messages ? undefined : last[last.length - 1]?.createdAt),
  });
};

export const useActivity = (id: string, type?: ActivityType) => {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: qk.activity(id, type),
    queryFn: ({ pageParam }) => api.listActivity(id, { type, before: pageParam, limit: PAGE.activity }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.length < PAGE.activity ? undefined : last[last.length - 1]?.createdAt),
  });
};
