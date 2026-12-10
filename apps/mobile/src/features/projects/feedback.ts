import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ApiError, isRetryable, type FileRef, type MilestoneKey, type ProjectOverview } from '@vizo/shared';
import { useApi } from '@/lib/api';
import { qk } from '@/lib/queries';

/**
 * The overview as it will look once `key` is approved: that step done (with the rating), the next one current, and the
 * project delivered when it was the last. A no-op unless `key` is the current step (never re-approves, never skips ahead).
 */
export function applyApproval(o: ProjectOverview, key: MilestoneKey, rating?: number, at = new Date().toISOString()): ProjectOverview {
  const ms = o.project.milestones;
  const i = ms.findIndex((m) => m.key === key);
  if (i < 0 || ms[i]!.status !== 'current') return o;
  const milestones = ms.map((m, j) =>
    j === i
      ? { ...m, status: 'done' as const, approvedAt: at, ...(rating ? { rating } : {}) }
      : j === i + 1 && m.status === 'upcoming'
        ? { ...m, status: 'current' as const }
        : m,
  );
  return { ...o, project: { ...o.project, milestones, status: i === ms.length - 1 ? ('delivered' as const) : o.project.status } };
}

/** What the server changed besides the milestone: the activity feed and (for change requests) the milestone thread. */
const refresh = (qc: QueryClient, id: string, ...parts: string[]) => parts.forEach((p) => void qc.invalidateQueries({ queryKey: [...qk.project(id), p] }));

export type ApproveVars = { key: MilestoneKey; rating?: number; note?: string };

/**
 * Approve = optimistic: the cache flips at once, a failed call puts the snapshot back, and either way we refetch the truth.
 * ponytail: not queued in the outbox — the server has no idempotency key for feedback, and an approval must not fire later by surprise.
 */
export function useApprove(projectId: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, rating, note }: ApproveVars) => api.submitFeedback(projectId, key, { type: 'approve', rating, note: note || undefined }),
    onMutate: async ({ key, rating }) => {
      await qc.cancelQueries({ queryKey: qk.overview(projectId) });
      const prev = qc.getQueryData<ProjectOverview>(qk.overview(projectId));
      if (prev) qc.setQueryData(qk.overview(projectId), applyApproval(prev, key, rating));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.overview(projectId), ctx.prev);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.overview(projectId) });
      refresh(qc, projectId, 'activity');
    },
  });
}

export type ChangesVars = { key: MilestoneKey; note: string; attachments: FileRef[] };

export function useRequestChanges(projectId: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, note, attachments }: ChangesVars) => api.submitFeedback(projectId, key, { type: 'changes', note, attachments }),
    onSettled: () => refresh(qc, projectId, 'activity', 'messages'),
  });
}

/** Which of our own messages explains a failed submit. */
export const feedbackErrorKey = (e: unknown): 'conflict' | 'network' | 'rateLimited' | 'generic' =>
  e instanceof ApiError && e.code === 'conflict' ? 'conflict' : e instanceof ApiError && e.code === 'rate_limited' ? 'rateLimited' : isRetryable(e) ? 'network' : 'generic';
