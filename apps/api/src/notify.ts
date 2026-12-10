/**
 * Push notifications (FCM via firebase-admin, initialised lazily; no credentials => log-only).
 * Honours per-project NotificationPrefs (level, digest, quiet hours in Asia/Qatar), bundles bursts within 60 s into one
 * "Omar posted N updates in <project>" push, prunes dead tokens, and never ships more than 120 chars of body text.
 */
import { DEFAULT_PREFS, inQuietHours, type Locale, type NotificationPrefs } from '@vizo/shared';
import type { ServiceAccount } from 'firebase-admin/app';
import type { BaseEnv } from './config';
import type { Log } from './ctx';
import type { PushJob, PushKind, Store } from './store';
import { clip, newId, nowIso } from './util';

export interface PushMsg {
  token: string;
  title: string;
  body: string;
  /** string-only FCM data: `link` (app route), `projectId`, `kind` */
  data: Record<string, string>;
}
export interface PushSender {
  /** returns the tokens FCM says are dead (UNREGISTERED) so they can be deleted */
  send(msgs: PushMsg[]): Promise<{ invalid: string[] }>;
}

export interface PushEvent {
  kind: PushKind;
  /** delivered even at level 'mentions' (mention, assigned task, review request, thread reply, digest) */
  important: boolean;
  /** app route, e.g. /project/<id>/task/<taskId> */
  link: string;
  vars?: Record<string, string>;
}
export interface NotifyResult {
  sent: number;
  queued: number;
  skipped?: 'project' | 'prefs' | 'no_devices';
}

export const BUNDLE_MS = 60_000;
const MAX_BODY = 120;
const DEAD = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

/* ─────────────── senders ─────────────── */

export function logSender(log: Log): PushSender {
  return {
    async send(msgs) {
      log.info({ count: msgs.length, kinds: [...new Set(msgs.map((m) => m.data.kind))] }, 'push (log-only, no FCM credentials)');
      return { invalid: [] };
    },
  };
}

export function createSender(env: BaseEnv, log: Log): PushSender {
  const raw = env.FCM_SERVICE_ACCOUNT_JSON;
  if (!raw) return logSender(log);
  let messaging: Promise<import('firebase-admin/messaging').Messaging> | undefined;
  const get = () =>
    (messaging ??= (async () => {
      const [{ initializeApp, cert }, { getMessaging }] = await Promise.all([import('firebase-admin/app'), import('firebase-admin/messaging')]);
      const account = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')) as ServiceAccount;
      return getMessaging(initializeApp({ credential: cert(account) }, 'vizo'));
    })());
  return {
    async send(msgs) {
      if (!msgs.length) return { invalid: [] };
      const m = await get();
      const res = await m.sendEach(
        msgs.map((x) => ({
          token: x.token,
          notification: { title: x.title, body: x.body },
          data: x.data,
          android: { priority: 'high' as const, notification: { tag: x.data.projectId } },
        })),
      );
      return { invalid: res.responses.flatMap((r, i) => (!r.success && DEAD.has(r.error?.code ?? '') ? [msgs[i]!.token] : [])) };
    },
  };
}

/* ─────────────── copy (EN + natural Arabic) ─────────────── */

const STATUS = {
  en: { todo: 'To do', in_progress: 'In progress', client_review: 'Client review', done: 'Done' },
  ar: { todo: 'للإنجاز', in_progress: 'قيد التنفيذ', client_review: 'بانتظار مراجعتك', done: 'مكتملة' },
} as const;

type Vars = Record<string, string>;
const COPY: Record<Locale, Record<PushKind | 'bundle', (v: Vars) => [title: string, body: string]>> = {
  en: {
    message: (v) => [v.project!, `Omar: ${v.text ?? ''}`],
    task_assigned: (v) => ['New task for you', `${v.taskKey} · ${v.title}`],
    task_review: (v) => ['Ready for your review', `${v.taskKey} · ${v.title}`],
    task_update: (v) => [v.project!, `${v.taskKey} moved to ${STATUS.en[v.status as keyof typeof STATUS.en] ?? v.status}`],
    file: (v) => [v.project!, `New file: ${v.name}`],
    request: (v) => [v.project!, `Your request ${v.taskKey} was ${v.state === 'accepted' ? 'accepted' : 'declined'}`],
    digest: (v) => ['Your weekly update', `${v.done} done, ${v.next} coming up, ${v.needed} need you · ${v.project}`],
    manual: (v) => [v.project!, v.text ?? ''],
    bundle: (v) => ['Vizo', `Omar posted ${v.n} updates in ${v.project}`],
  },
  ar: {
    message: (v) => [v.project!, `عمر: ${v.text ?? ''}`],
    task_assigned: (v) => ['مهمة جديدة لك', `${v.taskKey} · ${v.title}`],
    task_review: (v) => ['جاهز لمراجعتك', `${v.taskKey} · ${v.title}`],
    task_update: (v) => [v.project!, `${v.taskKey} انتقلت إلى «${STATUS.ar[v.status as keyof typeof STATUS.ar] ?? v.status}»`],
    file: (v) => [v.project!, `ملف جديد: ${v.name}`],
    request: (v) => [v.project!, v.state === 'accepted' ? `تم قبول طلبك ${v.taskKey}` : `تعذّر قبول طلبك ${v.taskKey}`],
    digest: (v) => ['ملخصك الأسبوعي', `${v.done} منجزة، ${v.next} قادمة، ${v.needed} بانتظارك · ${v.project}`],
    manual: (v) => [v.project!, v.text ?? ''],
    bundle: (v) => ['Vizo', `نشر عمر ${v.n} تحديثات في ${v.project}`],
  },
};

/** Exported for tests. Title <= 65, body <= 120 chars, always. */
export function render(locale: Locale, kind: PushKind | 'bundle', vars: Vars): { title: string; body: string } {
  const [title, body] = COPY[locale][kind](vars);
  return { title: clip(title, 65), body: clip(body, MAX_BODY) };
}

/* ─────────────── rules ─────────────── */

function allowed(p: NotificationPrefs, e: { kind: PushKind; important: boolean }) {
  if (p.level === 'none') return false;
  if (e.kind === 'digest' && !p.digest) return false;
  return p.level === 'all' || e.important;
}

/** First minute after `now` that is outside quiet hours (the window may wrap midnight). */
export function quietEnd(now: Date, q: { from: string; to: string }): Date {
  let t = Math.floor(now.getTime() / 60_000) * 60_000;
  for (let i = 0; i < 1440; i++) {
    t += 60_000;
    if (!inQuietHours(new Date(t), q)) return new Date(t);
  }
  return new Date(now.getTime() + 86_400_000);
}

export class Notifier {
  /** last immediate push per project (bundle window start). ponytail: in-process, one API instance. */
  private last = new Map<string, number>();

  constructor(
    private store: Store,
    private sender: PushSender,
    private log: Log,
  ) {}

  /** Decide, then send now / hold for the bundle window / hold until quiet hours end. Never throws. */
  async notify(projectId: string, evt: PushEvent, now = new Date()): Promise<NotifyResult> {
    try {
      const p = await this.store.getProject(projectId);
      if (!p || p.deletionRequestedAt) return { sent: 0, queued: 0, skipped: 'project' };
      const prefs = p.prefs ?? DEFAULT_PREFS;
      if (!allowed(prefs, evt)) return { sent: 0, queued: 0, skipped: 'prefs' };
      if (!(await this.store.listDevices(projectId)).length) return { sent: 0, queued: 0, skipped: 'no_devices' };

      const job: PushJob = {
        id: newId('psh'),
        projectId,
        kind: evt.kind,
        important: evt.important,
        link: evt.link,
        vars: evt.vars ?? {},
        sendAfter: now.toISOString(),
        createdAt: nowIso(),
      };
      if (prefs.quietHours.enabled && inQuietHours(now, prefs.quietHours)) {
        await this.store.enqueuePush({ ...job, sendAfter: quietEnd(now, prefs.quietHours).toISOString() });
        return { sent: 0, queued: 1 };
      }
      const since = now.getTime() - (this.last.get(projectId) ?? -Infinity);
      if (evt.kind !== 'digest' && evt.kind !== 'manual' && since < BUNDLE_MS) {
        await this.store.enqueuePush({ ...job, sendAfter: new Date(now.getTime() - since + BUNDLE_MS).toISOString() });
        return { sent: 0, queued: 1 };
      }
      this.last.set(projectId, now.getTime());
      return { sent: await this.deliver(projectId, p.title, [job]), queued: 0 };
    } catch (e) {
      this.log.error({ err: (e as Error).name }, 'notify failed');
      return { sent: 0, queued: 0 };
    }
  }

  /** Worker tick: send everything that is due (one bundled push per project), re-deferring during quiet hours. */
  async flush(now = new Date()): Promise<number> {
    let sent = 0;
    const due = await this.store.duePushes(now.toISOString(), 500);
    const byProject = new Map<string, PushJob[]>();
    for (const j of due) byProject.set(j.projectId, [...(byProject.get(j.projectId) ?? []), j]);

    for (const [projectId, jobs] of byProject) {
      try {
        const p = await this.store.getProject(projectId);
        const prefs = p?.prefs ?? DEFAULT_PREFS;
        const live = p && !p.deletionRequestedAt ? jobs.filter((j) => allowed(prefs, j)) : [];
        if (live.length && prefs.quietHours.enabled && inQuietHours(now, prefs.quietHours)) {
          const at = quietEnd(now, prefs.quietHours).toISOString();
          for (const j of live) await this.store.enqueuePush({ ...j, id: newId('psh'), sendAfter: at });
        } else if (live.length && p) {
          this.last.set(projectId, now.getTime());
          sent += await this.deliver(projectId, p.title, live);
        }
        await this.store.deletePushes(jobs.map((j) => j.id));
      } catch (e) {
        this.log.error({ err: (e as Error).name, projectId }, 'push flush failed'); // jobs stay queued, retried next tick
      }
    }
    return sent;
  }

  private async deliver(projectId: string, title: string, jobs: PushJob[]): Promise<number> {
    const devices = await this.store.listDevices(projectId);
    if (!devices.length || !jobs.length) return 0;
    const first = jobs[0]!;
    const one = jobs.length === 1;
    const msgs: PushMsg[] = devices.map((d) => {
      const vars = { ...(one ? first.vars : { n: String(jobs.length) }), project: clip(title, 60) };
      return {
        token: d.token,
        ...render(d.locale, one ? first.kind : 'bundle', vars),
        data: { link: one ? first.link : `/project/${projectId}/activity`, projectId, kind: one ? first.kind : 'bundle' },
      };
    });
    const { invalid } = await this.sender.send(msgs);
    if (invalid.length) await this.store.deleteDevicesByToken(invalid);
    return msgs.length - invalid.length;
  }
}
