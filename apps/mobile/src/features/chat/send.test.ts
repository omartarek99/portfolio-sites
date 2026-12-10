import { ApiError, type Message, type SendMessage } from '@vizo/shared';
import { getApi } from '@/lib/api';
import { flush, useOutboxStore } from '@/lib/outbox';
import { qk, queryClient } from '@/lib/queryClient';
import type { MessagePages } from '@/lib/queries';
import { flattenPages } from './cache';
import { enqueueMessage, retryFailed, sendJob, type SendPayload } from './send';

jest.mock('@/lib/api', () => ({ getApi: jest.fn(), isDemo: true, useApi: jest.fn() }));

const sendMessage = jest.fn<Promise<Message>, [string, SendMessage]>();
const outbox = () => useOutboxStore.getState();
const key = qk.messages('p1', null);

/** What the server does: dedupes on clientMsgId. */
const server = (seen = new Map<string, Message>()) =>
  sendMessage.mockImplementation(async (projectId, input) => {
    const hit = seen.get(input.clientMsgId);
    if (hit) return hit;
    const m: Message = {
      id: `msg_${seen.size + 1}`, projectId, threadParent: input.threadParent ?? null, author: 'client', authorName: 'Fatima',
      body: input.body, attachments: [], mentions: [], reactions: [], resolved: false, pinned: false, seenByOther: false,
      clientMsgId: input.clientMsgId, createdAt: new Date(Date.UTC(2026, 11, 9, 12, seen.size)).toISOString(),
    };
    seen.set(input.clientMsgId, m);
    return m;
  });

const payload = (body: string): SendPayload => ({ projectId: 'p1', body, threadParent: null, attachments: [], mentions: [] });
const job = (id: string, p: SendPayload) => ({ id, kind: 'chat.send', payload: p, createdAt: 0, attempts: 0, nextAt: 0 });

beforeEach(() => {
  useOutboxStore.setState({ jobs: [], failed: [] });
  queryClient.setQueryData<MessagePages>(key, { pages: [[]], pageParams: [undefined] });
  sendMessage.mockReset();
  (getApi as jest.Mock).mockReturnValue({ sendMessage });
});
afterAll(() => queryClient.clear());

describe('chat.send handler', () => {
  it('uses the job id as clientMsgId and is idempotent: running it twice leaves one message', async () => {
    const seen = new Map<string, Message>();
    server(seen);
    const p = payload('hello');
    await sendJob(p, job('job-00000001', p));
    await sendJob(p, job('job-00000001', p)); // retry after a lost response
    expect(sendMessage.mock.calls.map(([, i]) => i.clientMsgId)).toEqual(['job-00000001', 'job-00000001']);
    expect(seen.size).toBe(1);
    expect(flattenPages(queryClient.getQueryData<MessagePages>(key)).map((m) => m.body)).toEqual(['hello']);
  });

  it('retryable failures stay queued (cache untouched); a refused message is parked in `failed`', async () => {
    sendMessage.mockRejectedValueOnce(new ApiError('offline')).mockRejectedValueOnce(new ApiError('invalid', 400));
    await enqueueMessage(payload('a'));
    await flush();
    expect(outbox().jobs).toHaveLength(1);
    expect(outbox().jobs[0]!.attempts).toBe(1);
    expect(outbox().failed).toHaveLength(0);
    expect(flattenPages(queryClient.getQueryData<MessagePages>(key))).toEqual([]);

    outbox().jobs[0]!.nextAt = 0; // backoff elapsed
    await flush();
    expect(outbox().jobs).toHaveLength(0);
    expect(outbox().failed[0]).toMatchObject({ kind: 'chat.send', code: 'invalid' });
  });

  it('flushes in order once the connection is back', async () => {
    server();
    sendMessage.mockRejectedValueOnce(new ApiError('offline'));
    await enqueueMessage(payload('first'));
    await enqueueMessage(payload('second'));
    await flush();
    expect(outbox().jobs).toHaveLength(2); // `second` did not overtake `first`
    useOutboxStore.setState((s) => ({ jobs: s.jobs.map((j) => ({ ...j, nextAt: 0 })) }));
    await flush();
    expect(outbox().jobs).toHaveLength(0);
    expect(sendMessage.mock.calls.slice(1).map(([, i]) => i.body)).toEqual(['first', 'second']);
  });

  it('never sends a damaged persisted payload, and "try again" re-queues with a fresh key', async () => {
    server();
    useOutboxStore.setState({ jobs: [job('job-00000002', { projectId: 'p1' } as SendPayload)] });
    await flush();
    expect(sendMessage).not.toHaveBeenCalled();
    expect(outbox().failed[0]).toMatchObject({ id: 'job-00000002', code: 'invalid' });

    useOutboxStore.setState({ failed: [{ id: 'job-00000003', kind: 'chat.send', payload: payload('again'), code: 'invalid', at: 0 }] });
    await retryFailed(outbox().failed[0]!);
    await flush();
    expect(outbox().failed).toHaveLength(0);
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage.mock.calls[0]![1].clientMsgId).not.toBe('job-00000003');
  });
});
