import { ApiError } from '@vizo/shared';
import { backoff, flush, outbox, useOutboxStore } from './outbox';

const state = () => useOutboxStore.getState();
beforeEach(() => useOutboxStore.setState({ jobs: [], failed: [] }));

describe('outbox', () => {
  it('keeps a retryable failure with backoff, parks a non-retryable one in `failed`', async () => {
    outbox.register('flaky', async () => {
      throw new ApiError('offline');
    });
    outbox.register('bad', async () => {
      throw new ApiError('invalid', 400);
    });
    await outbox.enqueue('flaky', { n: 1 });
    await outbox.enqueue('bad', { n: 2 });
    await flush();

    expect(state().jobs).toHaveLength(1);
    expect(state().jobs[0]).toMatchObject({ kind: 'flaky', attempts: 1 });
    expect(state().jobs[0]!.nextAt).toBeGreaterThan(Date.now());
    expect(state().failed).toHaveLength(1);
    expect(state().failed[0]).toMatchObject({ kind: 'bad', code: 'invalid', payload: { n: 2 } });
  });

  it('the job id is the idempotency key, and re-enqueueing a pending id never duplicates', async () => {
    const seen: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    outbox.register('msg', async (_p, job) => {
      seen.push(job.id);
      await gate; // still "in flight" while we enqueue again
    });
    const id = await outbox.enqueue('msg', 'hi', 'client-msg-0001');
    await outbox.enqueue('msg', 'hi', 'client-msg-0001'); // e.g. a double-tap
    expect(state().jobs).toHaveLength(1);
    release();
    await flush();
    expect(id).toBe('client-msg-0001');
    expect(seen).toEqual(['client-msg-0001']);
    expect(state().jobs).toHaveLength(0);
  });

  it('is FIFO per kind: a stuck job blocks later jobs of its kind, never other kinds', async () => {
    const sent: string[] = [];
    let chatDown = true;
    outbox.register('chat', async (p: string) => {
      if (chatDown) throw new ApiError('server', 503);
      sent.push(p);
    });
    outbox.register('brief', async (p: string) => void sent.push(p));

    await outbox.enqueue('chat', 'A');
    await outbox.enqueue('chat', 'B');
    await outbox.enqueue('brief', 'C');
    await flush();
    expect(sent).toEqual(['C']); // B did not jump the queue, brief was not blocked

    chatDown = false;
    useOutboxStore.setState((s) => ({ jobs: s.jobs.map((j) => ({ ...j, nextAt: 0 })) })); // backoff elapsed
    await flush();
    expect(sent).toEqual(['C', 'A', 'B']);
    expect(state().jobs).toHaveLength(0);
  });

  it('leaves jobs of an unregistered kind untouched', async () => {
    await outbox.enqueue('not-registered-yet', 1);
    await flush();
    expect(state().jobs).toHaveLength(1);
    expect(state().failed).toHaveLength(0);
  });

  it('backs off exponentially with jitter, capped at 5 minutes', () => {
    expect(backoff(1, () => 0)).toBe(1000); // 2 s × 50 %
    expect(backoff(1, () => 1)).toBe(2000); // 2 s × 100 %
    expect(backoff(3, () => 1)).toBe(8000);
    expect(backoff(30, () => 1)).toBe(300_000);
    expect(backoff(30, () => 0)).toBe(150_000);
  });
});
