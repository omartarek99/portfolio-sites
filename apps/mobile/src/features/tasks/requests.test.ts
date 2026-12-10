import type { Task } from '@vizo/shared';
import { ApiError } from '@vizo/shared';
import { flush, outbox, useOutboxStore } from '@/lib/outbox';
import { qk, queryClient } from '@/lib/queryClient';

const mockApi = { createRequest: jest.fn() };
jest.mock('@/lib/api', () => ({ getApi: () => mockApi }));

// importing registers the 'request.create' handler, exactly as the app does at boot
import { enqueueRequest, retryRequest } from './requests';
import { REQUEST_KIND } from './taskLogic';

const created = { id: 'tsk_77', key: 'VZ-77', title: 'Warmer hero' } as Task;
const state = () => useOutboxStore.getState();

beforeEach(() => {
  useOutboxStore.setState({ jobs: [], failed: [] });
  mockApi.createRequest.mockReset().mockResolvedValue(created);
  queryClient.clear();
});

afterAll(() => queryClient.clear());

describe('request.create outbox job', () => {
  it('sends the validated payload with the JOB ID as the idempotency key, and drops the job', async () => {
    queryClient.setQueryData(qk.tasks('p1'), [] as Task[]);
    const id = await enqueueRequest({ projectId: 'p1', title: 'Warmer hero', description: 'More cream' });
    await flush();
    expect(mockApi.createRequest).toHaveBeenCalledTimes(1);
    expect(mockApi.createRequest).toHaveBeenCalledWith('p1', { title: 'Warmer hero', description: 'More cream' }, id);
    expect(state().jobs).toHaveLength(0);
    expect(queryClient.getQueryData<Task[]>(qk.tasks('p1'))).toEqual([created]); // real card replaces the Pending one
  });

  it('a double-tap on Send (same key) queues one job and creates one request', async () => {
    let release!: () => void;
    mockApi.createRequest.mockReturnValue(new Promise((r) => (release = () => r(created))));
    await enqueueRequest({ projectId: 'p1', title: 'Warmer hero' }, 'sheet-key-0001');
    await enqueueRequest({ projectId: 'p1', title: 'Warmer hero' }, 'sheet-key-0001');
    expect(state().jobs).toHaveLength(1);
    release();
    await flush();
    expect(mockApi.createRequest).toHaveBeenCalledTimes(1);
  });

  it('offline: the job stays queued with the same key and is retried, not duplicated', async () => {
    mockApi.createRequest.mockRejectedValueOnce(new ApiError('offline')).mockResolvedValue(created);
    const id = await enqueueRequest({ projectId: 'p1', title: 'Warmer hero' });
    await flush();
    expect(state().jobs).toHaveLength(1);
    useOutboxStore.setState((s) => ({ jobs: s.jobs.map((j) => ({ ...j, nextAt: 0 })) })); // backoff elapsed
    await flush();
    expect(state().jobs).toHaveLength(0);
    expect(mockApi.createRequest.mock.calls.map((c) => c[2])).toEqual([id, id]);
  });

  it('a rejected request lands in `failed`, and "Try again" re-queues it under a fresh key', async () => {
    mockApi.createRequest.mockRejectedValueOnce(new ApiError('invalid', 400));
    const id = await enqueueRequest({ projectId: 'p1', title: 'Warmer hero' });
    await flush();
    expect(state().failed.map((f) => f.id)).toEqual([id]);
    expect(await retryRequest(id, state().failed[0]!.payload)).toBe(true);
    await flush();
    expect(state().failed).toHaveLength(0);
    expect(mockApi.createRequest.mock.calls.map((c) => c[2])[1]).not.toBe(id);
  });

  it('a corrupt payload restored from disk never reaches the API', async () => {
    await outbox.enqueue(REQUEST_KIND, { projectId: 'p1', title: 'x' }); // too short
    await flush();
    expect(mockApi.createRequest).not.toHaveBeenCalled();
    expect(state().failed).toHaveLength(1);
    expect(await retryRequest('nope', { junk: true })).toBe(false);
  });
});
