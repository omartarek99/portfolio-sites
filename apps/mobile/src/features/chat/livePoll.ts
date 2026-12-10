/** Fallback while the socket is down (or in demo mode): the focused conversation polls its newest page every 15 s. */
import { onlineManager } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';
import type { ThreadRef } from '@vizo/shared';
import { getApi } from '@/lib/api';
import { PAGE, qk, type MessagePages } from '@/lib/queries';
import { queryClient } from '@/lib/queryClient';
import { useSocketStatus } from '@/lib/realtime';
import { upsertMessage } from './cache';

const POLL_MS = 15_000;

/** Fetch the newest page and merge it in. If it doesn't reach what we hold (a big gap), refetch instead. */
export async function pollNewest(pid: string, thread: ThreadRef | null) {
  const key = qk.messages(pid, thread);
  const cur = queryClient.getQueryData<MessagePages>(key);
  if (!cur) return;
  const page = await getApi().listMessages(pid, { threadKind: thread?.kind, threadId: thread?.id, limit: PAGE.messages });
  const have = new Set(cur.pages.flat().map((m) => m.id));
  if (page.length === PAGE.messages && have.size && !page.some((m) => have.has(m.id))) {
    return queryClient.invalidateQueries({ queryKey: key });
  }
  queryClient.setQueryData<MessagePages>(key, (d) => page.reduceRight<MessagePages | undefined>((acc, m) => upsertMessage(acc, m), d));
}

/** While the focused conversation has no live socket, poll its newest page every 15 s. */
export function useLivePoll(projectId: string, thread: ThreadRef | null) {
  const live = useSocketStatus() === 'live';
  const kind = thread?.kind;
  const id = thread?.id;
  useFocusEffect(
    useCallback(() => {
      if (live) return;
      const t = kind && id ? { kind, id } : null;
      const timer = setInterval(() => {
        if (AppState.currentState === 'active' && onlineManager.isOnline()) pollNewest(projectId, t).catch(() => {});
      }, POLL_MS);
      return () => clearInterval(timer);
    }, [live, projectId, kind, id]),
  );
}
