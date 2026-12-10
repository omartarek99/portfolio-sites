/**
 * "New request" goes through the outbox so it survives being offline / killed: the job id is the server's
 * Idempotency-Key (retries never create two tasks) and the Requests lane renders the queued job as a Pending card.
 * Imported (for its side effect) by WaitingOnMeCard, which Home renders at launch, so restored jobs find their handler;
 * jobs held while the handler was missing are flushed right after registering.
 */
import type { Task } from '@vizo/shared';
import { getApi } from '@/lib/api';
import { outbox } from '@/lib/outbox';
import { qk, queryClient } from '@/lib/queryClient';
import { upsertTask } from './taskActions';
import { REQUEST_KIND, RequestJob } from './taskLogic';

outbox.register<unknown>(REQUEST_KIND, async (raw, job) => {
  const { projectId, ...input } = RequestJob.parse(raw); // a job restored from disk is untrusted until parsed
  const created: Task = await getApi().createRequest(projectId, input, job.id);
  // the real card replaces the Pending one in the same tick the job leaves the queue → no flicker
  queryClient.setQueryData<Task[]>(qk.tasks(projectId), (old) => old && upsertTask(old, created));
  void queryClient.invalidateQueries({ queryKey: qk.tasks(projectId) });
  void queryClient.invalidateQueries({ queryKey: qk.overview(projectId) });
  return created;
});
void outbox.flush();

/** `id` makes a double-tap on Send a no-op (same job). */
export const enqueueRequest = (job: RequestJob, id?: string) => outbox.enqueue(REQUEST_KIND, job, id);

/** Failed sends keep their payload: "Try again" re-queues it under a fresh key. */
export async function retryRequest(failedId: string, payload: unknown): Promise<boolean> {
  const p = RequestJob.safeParse(payload);
  if (!p.success) return false;
  await enqueueRequest(p.data);
  outbox.dismissFailed(failedId);
  return true;
}
