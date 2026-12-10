/**
 * Tiny poll-loop job runner (no Agenda): every tick it flushes due / bundled / quiet-hours-deferred pushes, and on
 * Thursdays from 17:00 Asia/Qatar it runs the weekly digest exactly once (an idempotency-store lock per week).
 * ponytail: one worker instance; with several, add a lock around flush() (the digest is already locked).
 */
import { isWaitingOnClient } from '@vizo/shared';
import type { Log } from './ctx';
import { clientTasks, logActivity } from './domain';
import type { Notifier } from './notify';
import { noRealtime, type Realtime } from './realtime';
import type { Store } from './store';

export interface JobDeps {
  store: Store;
  notifier: Notifier;
  log: Log;
  /** inline mode passes the live Socket.IO so the digest shows up instantly; the worker process has none */
  rt?: Realtime;
}

const DAY = 86_400_000;
const qatar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Qatar',
  weekday: 'short',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});

/** 'YYYY-MM-DD' of the Qatar-local Thursday if it is Thursday 17:00 or later there, else null. */
export function digestSlot(now: Date): string | null {
  const p = Object.fromEntries(qatar.formatToParts(now).map((x) => [x.type, x.value]));
  return p.weekday === 'Thu' && Number(p.hour) >= 17 ? `${p.year}-${p.month}-${p.day}` : null;
}

/** One digest per active project: what got done in the last 7 days, what is coming, what needs the client. */
export async function runDigest(d: JobDeps, now = new Date()): Promise<number> {
  const since = new Date(now.getTime() - 7 * DAY).toISOString();
  const week = await d.store.listActivitySince(since);
  let n = 0;
  for (const p of await d.store.listProjects()) {
    if (p.status !== 'active' || p.deletionRequestedAt || p.prefs?.digest === false) continue;
    const tasks = (await clientTasks(d.store, p.id)).filter((t) => !t.isRequest);
    const done = week.filter((a) => a.projectId === p.id && a.type === 'task_completed').length;
    const next = tasks.filter((t) => t.status === 'todo' || t.status === 'in_progress').length;
    const needed = tasks.filter(isWaitingOnClient).length;
    if (!done && !next && !needed) continue; // nothing to say
    const vars = { done: String(done), next: String(next), needed: String(needed) };
    await logActivity({ store: d.store, rt: d.rt ?? noRealtime }, { projectId: p.id, actor: 'system', type: 'digest', meta: vars });
    await d.notifier.notify(p.id, { kind: 'digest', important: true, link: `/project/${p.id}/activity`, vars }, now);
    n++;
  }
  return n;
}

/** One pass of the loop. Exported for tests. */
export async function tick(d: JobDeps, now = new Date()): Promise<{ sent: number; digests: number }> {
  const sent = await d.notifier.flush(now);
  let digests = 0;
  const slot = digestSlot(now);
  if (slot && (await d.store.idemClaim(`job:digest:${slot}`, 8 * 24 * 3600))) {
    try {
      digests = await runDigest(d, now);
      await d.store.idemDone(`job:digest:${slot}`, digests);
    } catch (e) {
      await d.store.idemRelease(`job:digest:${slot}`); // try again next tick
      throw e;
    }
  }
  return { sent, digests };
}

/** Starts the loop; returns a stop function that waits for the running pass. */
export function startJobs(d: JobDeps, intervalMs = 15_000): () => Promise<void> {
  let running: Promise<unknown> = Promise.resolve();
  let stopped = false;
  const timer = setInterval(() => {
    running = running.then(() => (stopped ? undefined : tick(d).catch((e: Error) => d.log.error({ err: e.name }, 'job tick failed'))));
  }, intervalMs);
  return async () => {
    stopped = true;
    clearInterval(timer);
    await running;
  };
}
