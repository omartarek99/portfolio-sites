/**
 * Sending chat messages through the outbox: persisted, ordered, retried with backoff, never duplicated.
 *   job id == clientMsgId == the server's idempotency key, so a retry after a lost response returns the same message.
 * IMPORTANT: this module registers its handler at import time. Something that loads at boot must import it
 * (`lib/realtime.ts` does) so a message queued before the app was killed flushes without opening Chat first.
 */
import { z } from 'zod';
import { ApiError, SendMessage } from '@vizo/shared';
import { getApi } from '@/lib/api';
import { outbox, type FailedJob, type Job } from '@/lib/outbox';
import { qk, queryClient } from '@/lib/queryClient';
import type { MessagePages } from '@/lib/queries';
import { upsertMessage } from './cache';

export const SEND_KIND = 'chat.send';

/** What is persisted per queued message: the request body minus the key (the job id) plus the project. */
export const SendPayload = SendMessage.omit({ clientMsgId: true }).extend({ projectId: z.string().min(1).max(64) });
export type SendPayload = z.input<typeof SendPayload>;

/** Persisted data is a trust boundary too: it may be damaged or from an older build. */
export const parsePayload = (v: unknown) => {
  const r = SendPayload.safeParse(v);
  return r.success ? r.data : null;
};

export async function sendJob(payload: SendPayload, job: Job<SendPayload>) {
  const p = parsePayload(payload);
  if (!p) throw new ApiError('invalid', 400); // not retryable → parked in `failed` instead of looping forever
  const { projectId, ...input } = p;
  const msg = await getApi().sendMessage(projectId, { ...input, clientMsgId: job.id });
  // the same message also arrives over the socket; upsert dedupes by id and clientMsgId
  queryClient.setQueryData<MessagePages>(qk.messages(projectId, msg.threadParent), (d) => upsertMessage(d, msg));
  if (msg.threadParent) void queryClient.invalidateQueries({ queryKey: [...qk.project(projectId), 'activity'] });
  return msg;
}

outbox.register(SEND_KIND, sendJob);
void outbox.flush(); // jobs restored from disk before this handler existed were skipped

/** Queue a message; resolves once it is persisted (it then shows up as "Pending" until the server confirms). */
export const enqueueMessage = (p: SendPayload) => outbox.enqueue(SEND_KIND, p);

/** "Try again" on a message the server refused: a fresh job with a fresh key (the old one is spent). */
export async function retryFailed(f: FailedJob) {
  const p = parsePayload(f.payload);
  outbox.dismissFailed(f.id);
  if (p) await enqueueMessage(p);
}
