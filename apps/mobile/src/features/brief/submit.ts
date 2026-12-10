/**
 * Sending a brief = one outbox job (kind 'brief.submit', job id = idempotency key), so it survives offline,
 * app kills and server hiccups. This module registers the handler at import time: the integrator should import
 * it once at boot (see report) so a queued brief flushes even if the form is never opened again.
 *
 * What is never lost: the draft stays until the server confirmed (see `finish`); uploaded files are remembered
 * per job so a retry doesn't upload them twice; the receipt is kept so the success screen can appear later.
 */
import i18next from 'i18next';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ApiError, BriefInput, type BriefReceipt, type FileRef, type Locale, type VizoApi } from '@vizo/shared';
import { getApi } from '@/lib/api';
import { useOnline } from '@/lib/network';
import { outbox, useOutbox, useOutboxFailed, type FailedJob, type Job } from '@/lib/outbox';
import { jsonStorage } from '@/lib/storage';
import { uploadPicked, type PickedFile } from '@/lib/upload';
import { toast } from '@/ui/Toast'; // not the barrel: this module is logic and is imported at boot / in tests
import { useBriefDraft, type Draft } from './draft';

export const KIND = 'brief.submit';
const KEEP = 5; // receipts / upload ledgers remembered

/** What the outbox persists. `input.files` stays [] — the uploaded refs are added at send time. */
export interface BriefJob {
  input: BriefInput;
  files: PickedFile[];
}
/** A confirmed brief: the receipt plus the answers, kept so "Continue on WhatsApp" can quote them. */
export interface Sent extends BriefReceipt {
  input: BriefInput;
}

interface Subs {
  sent: Record<string, Sent>;
  /** per job: picked-file uri → FileRef already in storage */
  uploaded: Record<string, Record<string, FileRef>>;
  /** the notification pre-permission card is offered once, ever */
  pushAsked: boolean;
  /** transient (not persisted): the job whose handler is running now */
  live: { id: string | null; progress: number };
}

export const useBriefSubs = create<Subs>()(
  persist((): Subs => ({ sent: {}, uploaded: {}, pushAsked: false, live: { id: null, progress: 0 } }), {
    name: 'vizo.brief.sent.v1',
    storage: jsonStorage,
    partialize: ({ sent, uploaded, pushAsked }) => ({ sent, uploaded, pushAsked }),
  }),
);

const latest = <T>(o: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(o).slice(-KEEP));

function finish(id: string, receipt: BriefReceipt, input: BriefInput) {
  useBriefSubs.setState((s) => {
    const uploaded = { ...s.uploaded };
    delete uploaded[id];
    return { sent: latest({ ...s.sent, [id]: { ...receipt, input } }), uploaded };
  });
  // Confirmed → the draft may go (but only if it is still THIS brief; the user may have started another).
  const d = useBriefDraft.getState();
  if (d.jobId === id) d.reset();
  if (!watchers) toast.show(i18next.t('brief:toast.sent', { ref: receipt.refCode }), { tone: 'success' });
}

/** The form screen registers while mounted, so a background completion only toasts when nobody is looking at the result. */
let watchers = 0;
export const watchBriefs = () => {
  watchers++;
  return () => void watchers--;
};

/**
 * The outbox handler. Files go first (sequentially — simple progress, and a failure keeps the earlier uploads),
 * then the brief with the job id as idempotency key. Throws ApiError: retryable ones are retried by the outbox,
 * the rest end up in its `failed` list and the draft stays untouched.
 */
// ponytail: sequential uploads (≤ 3 × 10 MB) → Promise.all if brief uploads ever feel slow
export async function runSubmit(api: VizoApi, job: BriefJob, id: string): Promise<BriefReceipt> {
  const parsed = BriefInput.safeParse(job.input); // the persisted job is a trust boundary too
  if (!parsed.success) throw new ApiError('invalid', 400);
  const { files } = job;
  const live = (progress: number) => useBriefSubs.setState({ live: { id, progress } });
  try {
    live(0);
    const refs: FileRef[] = [];
    for (const [i, f] of files.entries()) {
      let ref: FileRef | undefined = useBriefSubs.getState().uploaded[id]?.[f.uri];
      if (!ref) {
        const up = await uploadPicked(api, f, 'brief', undefined, (p) => live((i + p) / files.length));
        ref = up;
        useBriefSubs.setState((s) => ({ uploaded: latest({ ...s.uploaded, [id]: { ...s.uploaded[id], [f.uri]: up } }) }));
      }
      refs.push(ref);
      live((i + 1) / files.length);
    }
    const receipt = await api.createBrief({ ...parsed.data, files: refs }, id);
    finish(id, receipt, job.input);
    return receipt;
  } finally {
    if (useBriefSubs.getState().live.id === id) useBriefSubs.setState({ live: { id: null, progress: 0 } });
  }
}

outbox.register<BriefJob>(KIND, (p, job) => runSubmit(getApi(), p, job.id));
void outbox.flush(); // jobs restored from disk before this module was imported are due now

const STEP_OF: Record<string, number> = { service: 0, budget: 1, deadline: 2 };

/**
 * Validate the draft and queue it. `ok: false` carries the step holding the first invalid answer.
 * Calling it twice for the same content re-uses the job id, so a double tap can never create two briefs.
 */
export function sendBrief(d: Draft, locale: Locale): { ok: true; id: string } | { ok: false; step: number } {
  const r = BriefInput.safeParse({
    service: d.service,
    budget: d.budget,
    deadline: d.deadline,
    name: d.name.trim() || undefined,
    details: d.details.trim() || undefined,
    files: [],
    locale,
  });
  if (!r.success) return { ok: false, step: STEP_OF[String(r.error.issues[0]?.path[0])] ?? 3 };
  const id = useBriefDraft.getState().begin();
  void outbox.enqueue<BriefJob>(KIND, { input: r.data, files: d.files }, id);
  return { ok: true, id };
}

export type SendStatus = 'idle' | 'sending' | 'queued' | 'sent' | 'failed';

/**
 * Where a send stands. `sending` = the handler is running (or about to, with a connection);
 * `queued` = saved and waiting for the network or a backoff timer.
 */
export function sendStatus(x: { sent?: Sent; job?: Job; failed?: FailedJob; live: boolean; online: boolean }): SendStatus {
  if (x.sent) return 'sent';
  if (x.failed) return 'failed';
  if (x.job) return x.live || (x.job.attempts === 0 && x.online) ? 'sending' : 'queued';
  return 'idle';
}

export function useSendStatus(id: string | null) {
  const sent = useBriefSubs((s) => (id ? s.sent[id] : undefined));
  const live = useBriefSubs((s) => id !== null && s.live.id === id);
  const progress = useBriefSubs((s) => (id !== null && s.live.id === id ? s.live.progress : 0));
  const job = useOutbox(KIND).find((j) => j.id === id);
  const failed = useOutboxFailed(KIND).find((f) => f.id === id);
  const online = useOnline();
  return { status: sendStatus({ sent, job, failed, live, online }), sent, failed, progress };
}

/** The oldest brief still waiting to go out (offline / retrying), or undefined — for a "Pending" banner on other screens. */
export const usePendingBrief = (): Job<BriefJob> | undefined => useOutbox(KIND)[0] as Job<BriefJob> | undefined;
