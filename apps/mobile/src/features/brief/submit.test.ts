import { ApiError, type BriefInput, type BriefReceipt, type UploadRequest, type VizoApi } from '@vizo/shared';
import { bootI18n } from '@/i18n';
import { flush, outbox, useOutboxStore } from '@/lib/outbox';
import { usePrefs } from '@/lib/prefs';
import { useBriefDraft } from './draft';
import { KIND, runSubmit, sendBrief, sendStatus, useBriefSubs, type BriefJob } from './submit';

jest.mock('react-native-reanimated', () => require('@/ui/reanimated.mock'));

const receipt = (): BriefReceipt => ({ refCode: 'VZ-ABCD23', createdAt: new Date().toISOString() });
const png = (name: string) => ({ uri: `file:///cache/${name}`, name, size: 2048, type: 'image/png' as const });

/** A fake VizoApi: records calls, `createBrief` behaviour is per test. */
function fake() {
  const createBrief = jest.fn<Promise<BriefReceipt>, [BriefInput, string]>(async () => receipt());
  const presignUpload = jest.fn(async (r: UploadRequest) => ({ key: `brief/${r.name}`, url: 'https://upload.invalid/x', headers: {}, expiresAt: new Date().toISOString() }));
  return { createBrief, presignUpload, api: { createBrief, presignUpload } as unknown as VizoApi };
}

const state = () => useOutboxStore.getState();
const due = () => useOutboxStore.setState((s) => ({ jobs: s.jobs.map((j) => ({ ...j, nextAt: 0 })) })); // backoff elapsed

beforeAll(() => {
  usePrefs.setState({ lang: 'en' });
  bootI18n();
});

let api: ReturnType<typeof fake>;
beforeEach(() => {
  useOutboxStore.setState({ jobs: [], failed: [] });
  useBriefSubs.setState({ sent: {}, uploaded: {}, pushAsked: false, live: { id: null, progress: 0 } });
  useBriefDraft.getState().reset();
  const d = useBriefDraft.getState();
  d.set({ service: 'website', budget: '500-1000', deadline: 'month', name: ' Sara ', details: 'A shop' });
  d.addFiles([png('logo.png'), png('ref.png')]);
  api = fake();
  outbox.register<BriefJob>(KIND, (p, job) => runSubmit(api.api, p, job.id)); // the real handler, pointed at the fake API
});

describe('sending a brief', () => {
  it('uploads the files, sends with the job id as idempotency key, and only then clears the draft', async () => {
    const r = sendBrief(useBriefDraft.getState(), 'en');
    if (!r.ok) throw new Error('should be valid');
    expect(useBriefDraft.getState().service).toBe('website'); // still there: nothing is confirmed yet
    await flush();

    expect(api.presignUpload).toHaveBeenCalledTimes(2);
    expect(api.createBrief).toHaveBeenCalledTimes(1);
    const [input, key] = api.createBrief.mock.calls[0]!;
    expect(key).toBe(r.id);
    expect(input).toMatchObject({ service: 'website', budget: '500-1000', deadline: 'month', name: 'Sara', locale: 'en' });
    expect(input.files?.map((f) => f.key)).toEqual(['brief/logo.png', 'brief/ref.png']);

    expect(useBriefSubs.getState().sent[r.id]?.refCode).toBe('VZ-ABCD23');
    expect(useBriefSubs.getState().uploaded[r.id]).toBeUndefined();
    expect(useBriefDraft.getState()).toMatchObject({ service: null, files: [], jobId: null });
    expect(state().jobs).toHaveLength(0);
  });

  it('a retryable failure keeps the job and draft; the retry re-uses the key and does not upload again', async () => {
    api.createBrief.mockRejectedValueOnce(new ApiError('offline'));
    const r = sendBrief(useBriefDraft.getState(), 'en');
    if (!r.ok) throw new Error('should be valid');
    await flush();

    expect(state().jobs).toHaveLength(1);
    expect(state().jobs[0]).toMatchObject({ id: r.id, attempts: 1 });
    expect(useBriefDraft.getState()).toMatchObject({ service: 'website', jobId: r.id });
    expect(api.presignUpload).toHaveBeenCalledTimes(2);

    due();
    await flush();
    expect(api.presignUpload).toHaveBeenCalledTimes(2); // files already uploaded
    expect(api.createBrief.mock.calls.map((c) => c[1])).toEqual([r.id, r.id]); // same idempotency key both times
    expect(state().jobs).toHaveLength(0);
    expect(useBriefSubs.getState().sent[r.id]).toBeDefined();
  });

  it('a non-retryable failure is reported, never retried, and never costs the draft', async () => {
    api.createBrief.mockRejectedValue(new ApiError('invalid', 400));
    const r = sendBrief(useBriefDraft.getState(), 'en');
    if (!r.ok) throw new Error('should be valid');
    await flush();

    expect(state().jobs).toHaveLength(0);
    expect(state().failed[0]).toMatchObject({ id: r.id, kind: KIND, code: 'invalid' });
    expect(api.createBrief).toHaveBeenCalledTimes(1);
    expect(useBriefDraft.getState()).toMatchObject({ service: 'website', name: ' Sara ', jobId: r.id });
    expect(useBriefDraft.getState().files).toHaveLength(2);
    expect(sendStatus({ failed: state().failed[0], live: false, online: true })).toBe('failed');
  });

  it('refuses an invalid draft before anything is queued, and a double tap never makes two briefs', async () => {
    useBriefDraft.getState().set({ budget: null });
    expect(sendBrief(useBriefDraft.getState(), 'en')).toEqual({ ok: false, step: 1 });
    expect(state().jobs).toHaveLength(0);

    useBriefDraft.getState().set({ budget: 'unsure' });
    const a = sendBrief(useBriefDraft.getState(), 'en');
    const b = sendBrief(useBriefDraft.getState(), 'en');
    expect(a).toEqual(b);
    await flush();
    expect(api.createBrief).toHaveBeenCalledTimes(1);
  });

  it('rejects a corrupted persisted job as invalid (not retryable)', async () => {
    await expect(runSubmit(api.api, { input: { service: 'nope' } as unknown as BriefInput, files: [] }, 'job-12345678')).rejects.toMatchObject({ code: 'invalid', retryable: false });
  });
});

describe('sendStatus', () => {
  const job = { id: 'a', kind: KIND, payload: null, createdAt: 0, attempts: 0, nextAt: 0 };
  it('tells sending from saved-for-later', () => {
    expect(sendStatus({ live: false, online: true })).toBe('idle');
    expect(sendStatus({ job, live: false, online: true })).toBe('sending');
    expect(sendStatus({ job, live: false, online: false })).toBe('queued'); // offline: saved, will send
    expect(sendStatus({ job: { ...job, attempts: 2 }, live: false, online: true })).toBe('queued'); // backing off
    expect(sendStatus({ job: { ...job, attempts: 2 }, live: true, online: true })).toBe('sending');
    expect(sendStatus({ sent: { ...receipt(), input: {} as BriefInput }, job, live: false, online: true })).toBe('sent');
  });
});
