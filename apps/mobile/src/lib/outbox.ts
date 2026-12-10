/**
 * Persisted offline queue for writes that must not be lost (brief, request, chat message).
 *
 *   outbox.register('message', (payload, job) => api.sendMessage(pid, { ...payload, clientMsgId: job.id }));
 *   const id = await outbox.enqueue('message', payload);     // job id == idempotency key
 *
 * - FIFO *per kind*: a stuck chat message never blocks a brief, but messages always go out in order.
 * - Retryable ApiError (offline/5xx/429) → keep, exponential backoff + jitter, capped at 5 min.
 * - Anything else → dropped from the queue and parked in a small `failed` list so the UI can tell the user.
 * - Flushes on enqueue, reconnect, app foreground, boot, and when the next backoff timer fires.
 * Register handlers at module top level of the owning feature so jobs restored from disk find them.
 */
import { onlineManager } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';
import { isRetryable, type ErrorCode } from '@vizo/shared';
import { jsonStorage } from './storage';

export interface Job<P = unknown> {
  /** doubles as the server-side idempotency key */
  id: string;
  kind: string;
  payload: P;
  createdAt: number;
  attempts: number;
  /** epoch ms before which the job must not be retried */
  nextAt: number;
}
export interface FailedJob {
  id: string;
  kind: string;
  payload: unknown;
  code: ErrorCode;
  at: number;
}
type Handler<P> = (payload: P, job: Job<P>) => Promise<unknown>;

const CAP_MS = 5 * 60_000;
const MAX_FAILED = 10;

/** Equal-jitter exponential backoff: 2 s, 4 s, 8 s … capped at 5 min, each randomised to 50-100 %. */
export const backoff = (attempts: number, rnd = Math.random) =>
  Math.min(CAP_MS, 1000 * 2 ** attempts) * (0.5 + rnd() / 2);

/** Unique enough for idempotency keys (8-64 chars, matches SendMessage.clientMsgId). */
export const newId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 8);

interface State {
  jobs: Job[];
  failed: FailedJob[];
}

export const useOutboxStore = create<State>()(
  persist((): State => ({ jobs: [], failed: [] }), {
    name: 'vizo.outbox.v1',
    storage: jsonStorage,
    // A job enqueued before disk hydration finishes must survive the merge.
    merge: (persisted, current) => {
      const p = persisted as Partial<State> | undefined;
      return { jobs: [...(p?.jobs ?? []), ...current.jobs], failed: p?.failed ?? current.failed };
    },
    onRehydrateStorage: () => () => void flush(),
  }),
);

const handlers = new Map<string, Handler<never>>();
let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

const patch = (f: (s: State) => Partial<State>) => useOutboxStore.setState(f);
const drop = (id: string) => patch((s) => ({ jobs: s.jobs.filter((j) => j.id !== id) }));

async function pass() {
  const blocked = new Set<string>(); // kinds that must wait (order!)
  for (const job of useOutboxStore.getState().jobs) {
    if (blocked.has(job.kind)) continue;
    const handler = handlers.get(job.kind) as Handler<unknown> | undefined;
    if (!handler || job.nextAt > Date.now() || !onlineManager.isOnline()) {
      blocked.add(job.kind);
      continue;
    }
    try {
      await handler(job.payload, job);
      drop(job.id);
    } catch (e) {
      if (isRetryable(e)) {
        const attempts = job.attempts + 1;
        patch((s) => ({
          jobs: s.jobs.map((j) => (j.id === job.id ? { ...j, attempts, nextAt: Date.now() + backoff(attempts) } : j)),
        }));
        blocked.add(job.kind);
      } else {
        const code = (e as { code?: ErrorCode }).code ?? 'invalid';
        patch((s) => ({
          jobs: s.jobs.filter((j) => j.id !== job.id),
          failed: [{ id: job.id, kind: job.kind, payload: job.payload, code, at: Date.now() }, ...s.failed].slice(0, MAX_FAILED),
        }));
      }
    }
  }
  // wake up when the earliest backed-off job is due
  clearTimeout(timer);
  const due = Math.min(...useOutboxStore.getState().jobs.map((j) => j.nextAt).filter((t) => t > Date.now()));
  if (Number.isFinite(due)) {
    timer = setTimeout(() => void flush(), due - Date.now());
    (timer as { unref?: () => void }).unref?.(); // don't keep Node/jest alive
  }
}

/** Run one pass; calls made while a pass is running trigger exactly one more pass afterwards. */
export function flush(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  const p = (async () => {
    do {
      again = false;
      await pass();
    } while (again);
  })().finally(() => {
    running = null;
  });
  running = p;
  return p;
}

export const outbox = {
  register<P>(kind: string, handler: Handler<P>) {
    handlers.set(kind, handler as Handler<never>);
  },

  /** Persist a job, then try to send it. Re-enqueueing an existing id is a no-op (double-tap safe). */
  async enqueue<P>(kind: string, payload: P, id: string = newId()): Promise<string> {
    if (!useOutboxStore.getState().jobs.some((j) => j.id === id)) {
      const job: Job = { id, kind, payload, createdAt: Date.now(), attempts: 0, nextAt: 0 };
      patch((s) => ({ jobs: [...s.jobs, job] }));
    }
    void flush();
    return id;
  },

  flush,

  dismissFailed(id?: string) {
    patch((s) => ({ failed: id ? s.failed.filter((f) => f.id !== id) : [] }));
  },
};

/** Call once from AppProviders: flush now, on reconnect and when the app returns to the foreground. */
export function bootOutbox(): () => void {
  const offOnline = onlineManager.subscribe((online) => online && void flush());
  const app = AppState.addEventListener('change', (s) => s === 'active' && void flush());
  void flush();
  return () => {
    offOnline();
    app.remove();
    clearTimeout(timer);
  };
}

/** Pending jobs (optionally of one kind), oldest first → render "Pending" chips. */
export const useOutbox = (kind?: string): Job[] =>
  useOutboxStore(useShallow((s) => (kind ? s.jobs.filter((j) => j.kind === kind) : s.jobs)));

export const useOutboxFailed = (kind?: string): FailedJob[] =>
  useOutboxStore(useShallow((s) => (kind ? s.failed.filter((f) => f.kind === kind) : s.failed)));
