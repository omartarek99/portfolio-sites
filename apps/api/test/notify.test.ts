import { DEFAULT_PREFS, type NotificationPrefs } from '@vizo/shared';
import { describe, expect, it } from 'vitest';
import { createProject, logActivity } from '../src/domain';
import { digestSlot, runDigest, startJobs, tick } from '../src/jobs';
import { MemoryStore } from '../src/memory';
import { BUNDLE_MS, Notifier, quietEnd, render, type PushEvent, type PushMsg, type PushSender } from '../src/notify';
import { noRealtime } from '../src/realtime';
import type { TaskRec } from '../src/store';
import { nowIso } from '../src/util';

const silent = { info() {}, warn() {}, error() {} };
const OPEN: NotificationPrefs = { level: 'all', digest: true, quietHours: { enabled: false, from: '22:00', to: '08:00' } };
// 23:00 in Qatar (UTC+3, no DST) -> inside the default 22:00-08:00 quiet window; 08:00 Qatar = 05:00Z
const NIGHT = new Date('2026-12-09T20:00:00Z');
const MORNING = new Date('2026-12-10T05:00:00Z');
const NOON = new Date('2026-12-09T09:00:00Z'); // 12:00 Qatar

async function setup(prefs: NotificationPrefs | null = OPEN, o: { dead?: string[]; throws?: boolean } = {}) {
  const store = new MemoryStore();
  const sent: PushMsg[] = [];
  const sender: PushSender = {
    async send(m) {
      if (o.throws) throw new Error('fcm down https://secret.example/token=abc');
      sent.push(...m);
      return { invalid: m.filter((x) => o.dead?.includes(x.token)).map((x) => x.token) };
    },
  };
  const errors: object[] = [];
  const notifier = new Notifier(store, sender, { ...silent, error: (x) => void errors.push(x) });
  const p = await createProject(store, { title: 'Al Fanar Bakery', clientName: 'Fatima', kind: 'website' });
  if (prefs) await store.updateProject(p.id, { prefs });
  const dev = (token: string, locale: 'en' | 'ar' = 'en') => store.upsertDevice({ token, projectId: p.id, locale, platform: 'android', createdAt: nowIso() });
  await dev('token-en-0000000001');
  return { store, notifier, sent, errors, p, dev };
}

const evt = (o: Partial<PushEvent> = {}): PushEvent => ({ kind: 'task_update', important: false, link: '/project/x/tasks', vars: { taskKey: 'VZ-3', status: 'done' }, ...o });

describe('render', () => {
  it('never exceeds 65 chars of title or 120 chars of body, in both languages', () => {
    const long = 'ب'.repeat(500);
    for (const locale of ['en', 'ar'] as const) {
      for (const kind of ['message', 'task_assigned', 'task_review', 'task_update', 'file', 'request', 'digest', 'manual', 'bundle'] as const) {
        const r = render(locale, kind, { project: 'P'.repeat(200), text: long, title: long, name: long, taskKey: 'VZ-1', status: 'done', state: 'accepted', n: '4', done: '1', next: '2', needed: '3' });
        expect(r.title.length, `${locale} ${kind}`).toBeLessThanOrEqual(65);
        expect(r.body.length, `${locale} ${kind}`).toBeLessThanOrEqual(120);
      }
    }
    expect(render('en', 'message', { project: 'P', text: 'x'.repeat(300) }).body.endsWith('…')).toBe(true);
  });

  it('bundles read "Omar posted N updates in <project>" (and natural Arabic)', () => {
    expect(render('en', 'bundle', { n: '4', project: 'Al Fanar' }).body).toBe('Omar posted 4 updates in Al Fanar');
    expect(render('ar', 'bundle', { n: '4', project: 'الفنار' }).body).toMatch(/[؀-ۿ]/);
  });
});

describe('Notifier.notify', () => {
  it('sends to every device with a deep link, the project id, and nothing but short text', async () => {
    const s = await setup();
    await s.dev('token-ar-0000000002', 'ar');
    const r = await s.notifier.notify(s.p.id, evt({ kind: 'message', link: `/project/${s.p.id}/chat`, vars: { text: 'y'.repeat(400) } }), NOON);
    expect(r).toEqual({ sent: 2, queued: 0 });
    expect(s.sent.map((m) => m.token).sort()).toEqual(['token-ar-0000000002', 'token-en-0000000001']);
    for (const m of s.sent) {
      expect(m.data).toEqual({ link: `/project/${s.p.id}/chat`, projectId: s.p.id, kind: 'message' });
      expect(m.body.length).toBeLessThanOrEqual(120);
      expect(m.title).toBe('Al Fanar Bakery');
      expect(Object.values(m.data).every((v) => typeof v === 'string')).toBe(true); // FCM data must be string-only
    }
    expect(s.sent.find((m) => m.token.includes('ar'))!.body.startsWith('عمر')).toBe(true); // per-device language
    expect(s.sent.find((m) => m.token.includes('en'))!.body.startsWith('Omar')).toBe(true);
  });

  it.each([
    ['level none', { ...OPEN, level: 'none' as const }, evt({ important: true }), 'prefs'],
    ['mentions, not important', { ...OPEN, level: 'mentions' as const }, evt(), 'prefs'],
    ['digest turned off', { ...OPEN, digest: false }, evt({ kind: 'digest', important: true }), 'prefs'],
  ])('skips: %s', async (_n, prefs, e, why) => {
    const s = await setup(prefs);
    expect(await s.notifier.notify(s.p.id, e, NOON)).toEqual({ sent: 0, queued: 0, skipped: why });
    expect(s.sent).toEqual([]);
  });

  it('skips unknown projects, projects pending deletion, and projects without devices', async () => {
    const s = await setup();
    expect(await s.notifier.notify('prj_nope', evt(), NOON)).toMatchObject({ skipped: 'project' });
    const lone = await createProject(s.store, { title: 'Lone', clientName: 'X', kind: 'video' });
    expect(await s.notifier.notify(lone.id, evt({ important: true }), NOON)).toMatchObject({ skipped: 'no_devices' });
    await s.store.updateProject(s.p.id, { deletionRequestedAt: nowIso() });
    expect(await s.notifier.notify(s.p.id, evt(), NOON)).toMatchObject({ skipped: 'project' });
  });

  it('level "mentions" still delivers important events; default prefs apply when none are stored', async () => {
    const s = await setup(null); // no prefs -> DEFAULT_PREFS (mentions, quiet 22-08)
    expect(DEFAULT_PREFS.level).toBe('mentions');
    expect(await s.notifier.notify(s.p.id, evt({ important: false }), NOON)).toMatchObject({ skipped: 'prefs' });
    expect(await s.notifier.notify(s.p.id, evt({ kind: 'task_review', important: true, vars: { taskKey: 'VZ-1', title: 'Hero' } }), NOON)).toEqual({ sent: 1, queued: 0 });
    expect(s.sent[0]).toMatchObject({ title: 'Ready for your review', body: 'VZ-1 · Hero' });
  });

  it('holds pushes during quiet hours (Asia/Qatar) until they end, then delivers them in one bundle', async () => {
    const s = await setup({ ...OPEN, quietHours: { enabled: true, from: '22:00', to: '08:00' } });
    expect(await s.notifier.notify(s.p.id, evt({ important: true }), NIGHT)).toEqual({ sent: 0, queued: 1 });
    expect(await s.notifier.notify(s.p.id, evt({ important: true, vars: { taskKey: 'VZ-4', status: 'done' } }), new Date(NIGHT.getTime() + 600_000))).toEqual({ sent: 0, queued: 1 });
    expect(s.sent).toEqual([]);
    const jobs = await s.store.duePushes('9999', 10);
    expect(jobs.map((j) => j.sendAfter)).toEqual([MORNING.toISOString(), MORNING.toISOString()]);

    expect(await s.notifier.flush(new Date(MORNING.getTime() - 1000))).toBe(0); // not yet
    expect(await s.notifier.flush(MORNING)).toBe(1);
    expect(s.sent).toHaveLength(1);
    expect(s.sent[0]!.body).toBe('Omar posted 2 updates in Al Fanar Bakery');
    expect(s.sent[0]!.data.link).toBe(`/project/${s.p.id}/activity`);
    expect(await s.store.duePushes('9999', 10)).toEqual([]);
  });

  it('a push that comes due while quiet hours started is deferred again, not sent', async () => {
    const s = await setup({ ...OPEN, quietHours: { enabled: true, from: '22:00', to: '08:00' } });
    await s.store.enqueuePush({ id: 'psh_1', projectId: s.p.id, kind: 'task_update', important: true, link: '/x', vars: {}, sendAfter: NOON.toISOString(), createdAt: NOON.toISOString() });
    expect(await s.notifier.flush(NIGHT)).toBe(0);
    const [j] = await s.store.duePushes('9999', 10);
    expect(j!.sendAfter).toBe(MORNING.toISOString());
    expect(s.sent).toEqual([]);
  });

  it('bundles a burst within 60 s: first goes out, the rest become one "N updates" push', async () => {
    const s = await setup();
    const t0 = NOON.getTime();
    expect(await s.notifier.notify(s.p.id, evt(), new Date(t0))).toEqual({ sent: 1, queued: 0 });
    for (let i = 1; i <= 4; i++) expect(await s.notifier.notify(s.p.id, evt({ vars: { taskKey: `VZ-${i}`, status: 'done' } }), new Date(t0 + i * 5000))).toEqual({ sent: 0, queued: 1 });
    expect(s.sent).toHaveLength(1);
    expect(await s.notifier.flush(new Date(t0 + 30_000))).toBe(0); // window still open
    expect(await s.notifier.flush(new Date(t0 + BUNDLE_MS + 1))).toBe(1);
    expect(s.sent.at(-1)!.body).toBe('Omar posted 4 updates in Al Fanar Bakery');
    expect(s.sent.at(-1)!.data).toMatchObject({ kind: 'bundle', link: `/project/${s.p.id}/activity` });
    // after the window a new push is immediate again
    expect(await s.notifier.notify(s.p.id, evt(), new Date(t0 + 3 * BUNDLE_MS))).toEqual({ sent: 1, queued: 0 });
  });

  it('a single queued push is delivered as itself (its own text and link), not as "1 update"', async () => {
    const s = await setup();
    const t0 = NOON.getTime();
    await s.notifier.notify(s.p.id, evt(), new Date(t0));
    await s.notifier.notify(s.p.id, evt({ kind: 'file', link: `/project/${s.p.id}/file/fil_1`, vars: { name: 'logo.png' } }), new Date(t0 + 1000));
    await s.notifier.flush(new Date(t0 + BUNDLE_MS + 1));
    expect(s.sent.at(-1)).toMatchObject({ body: 'New file: logo.png', data: { link: `/project/${s.p.id}/file/fil_1`, kind: 'file' } });
  });

  it('bundles are per project, and digests / manual nudges are never held back', async () => {
    const s = await setup();
    const other = await createProject(s.store, { title: 'Other', clientName: 'Y', kind: 'video' });
    await s.store.updateProject(other.id, { prefs: OPEN });
    await s.store.upsertDevice({ token: 'token-other-000001', projectId: other.id, locale: 'en', platform: 'android', createdAt: nowIso() });
    const t0 = NOON.getTime();
    await s.notifier.notify(s.p.id, evt(), new Date(t0));
    expect(await s.notifier.notify(other.id, evt(), new Date(t0 + 1000))).toEqual({ sent: 1, queued: 0 });
    expect(await s.notifier.notify(s.p.id, evt({ kind: 'manual', important: true, vars: { text: 'hello' } }), new Date(t0 + 2000))).toEqual({ sent: 1, queued: 0 });
    expect(await s.notifier.notify(s.p.id, evt({ kind: 'digest', important: true, vars: { done: '1', next: '2', needed: '0' } }), new Date(t0 + 3000))).toEqual({ sent: 1, queued: 0 });
  });

  it('flush drops queued pushes whose project was deleted or whose prefs now forbid them', async () => {
    const s = await setup();
    const t0 = NOON.getTime();
    await s.notifier.notify(s.p.id, evt(), new Date(t0));
    await s.notifier.notify(s.p.id, evt(), new Date(t0 + 1000));
    await s.store.updateProject(s.p.id, { prefs: { ...OPEN, level: 'none' } });
    expect(await s.notifier.flush(new Date(t0 + BUNDLE_MS + 1))).toBe(0);
    expect(await s.store.duePushes('9999', 10)).toEqual([]);
    expect(s.sent).toHaveLength(1);
  });

  it('removes tokens FCM reports as unregistered, and does not count them as sent', async () => {
    const s = await setup(OPEN, { dead: ['token-dead-00000001'] });
    await s.dev('token-dead-00000001');
    const r = await s.notifier.notify(s.p.id, evt(), NOON);
    expect(r.sent).toBe(1);
    expect((await s.store.listDevices(s.p.id)).map((d) => d.token)).toEqual(['token-en-0000000001']);
  });

  it('never throws, and logs no tokens or error messages, when the sender fails', async () => {
    const s = await setup(OPEN, { throws: true });
    expect(await s.notifier.notify(s.p.id, evt(), NOON)).toEqual({ sent: 0, queued: 0 });
    expect(JSON.stringify(s.errors)).not.toContain('secret');
    expect(JSON.stringify(s.errors)).not.toContain('token-en');
  });
});

describe('quietEnd', () => {
  it('finds the first minute outside a window that wraps midnight, and one that does not', () => {
    expect(quietEnd(NIGHT, { from: '22:00', to: '08:00' }).toISOString()).toBe(MORNING.toISOString());
    expect(quietEnd(new Date('2026-12-09T07:30:00Z'), { from: '10:00', to: '11:00' }).toISOString()).toBe('2026-12-09T08:00:00.000Z'); // 10:30 Qatar -> 11:00 Qatar
    expect(quietEnd(NOON, { from: '22:00', to: '08:00' }).toISOString()).toBe('2026-12-09T09:01:00.000Z'); // not quiet: next minute
  });
});

/* ─────────────── jobs ─────────────── */

describe('digestSlot', () => {
  it('is the Qatar-local Thursday from 17:00, and null at any other time', () => {
    expect(digestSlot(new Date('2026-12-10T13:59:00Z'))).toBeNull(); // 16:59 Thu
    expect(digestSlot(new Date('2026-12-10T14:00:00Z'))).toBe('2026-12-10'); // 17:00 Thu
    expect(digestSlot(new Date('2026-12-10T20:59:00Z'))).toBe('2026-12-10'); // 23:59 Thu
    expect(digestSlot(new Date('2026-12-10T21:00:00Z'))).toBeNull(); // 00:00 Fri
    expect(digestSlot(new Date('2026-12-09T14:00:00Z'))).toBeNull(); // Wednesday
    expect(digestSlot(new Date('2026-12-17T15:00:00Z'))).toBe('2026-12-17'); // next Thursday
  });
});

describe('weekly digest', () => {
  const THU = new Date('2026-12-10T14:05:00Z');

  async function withWork() {
    const s = await setup();
    const task = (n: number, o: Partial<TaskRec>): TaskRec => ({
      id: `tsk_j${n}`, key: `VZ-9${n}`, projectId: s.p.id, title: `T${n}`, status: 'todo', priority: 'medium', labels: [], assignee: 'omar',
      checklist: [], attachments: [], isRequest: false, order: 100 + n, createdAt: nowIso(), updatedAt: nowIso(), visibleToClient: true, lastActor: 'omar', ...o,
    });
    for (const t of await s.store.listTasks(s.p.id)) await s.store.deleteTask(s.p.id, t.id);
    await s.store.insertTask(task(1, { status: 'in_progress' }));
    await s.store.insertTask(task(2, { status: 'todo', assignee: 'client' }));
    await s.store.insertTask(task(3, { status: 'client_review' }));
    await s.store.insertTask(task(4, { status: 'done' }));
    await s.store.insertTask(task(5, { status: 'todo', visibleToClient: false })); // internal: never counted
    const ctx = { store: s.store, rt: noRealtime };
    await logActivity(ctx, { projectId: s.p.id, actor: 'omar', type: 'task_completed', meta: { taskKey: 'VZ-94' } });
    await logActivity(ctx, { projectId: s.p.id, actor: 'omar', type: 'task_completed', meta: { taskKey: 'VZ-95' } });
    await logActivity(ctx, { projectId: s.p.id, actor: 'omar', type: 'task_moved' }); // not a completion
    return { ...s, deps: { store: s.store, notifier: s.notifier, log: silent } };
  }

  it('summarises the week per project: done, coming up, needs the client', async () => {
    const s = await withWork();
    expect(await runDigest(s.deps, new Date())).toBe(1);
    const [a] = await s.store.listActivity(s.p.id, { type: 'digest', limit: 5 });
    expect(a).toMatchObject({ actor: 'system', meta: { done: '2', next: '2', needed: '2' } });
    expect(s.sent).toHaveLength(1);
    expect(s.sent[0]).toMatchObject({ title: 'Your weekly update', body: '2 done, 2 coming up, 2 need you · Al Fanar Bakery', data: { kind: 'digest', link: `/project/${s.p.id}/activity` } });
  });

  it('leaves out projects with digests off, paused/delivered, pending deletion, or nothing to say', async () => {
    const s = await withWork();
    await s.store.updateProject(s.p.id, { prefs: { ...OPEN, digest: false } });
    expect(await runDigest(s.deps, new Date())).toBe(0);
    await s.store.updateProject(s.p.id, { prefs: OPEN, status: 'paused' });
    expect(await runDigest(s.deps, new Date())).toBe(0);
    await s.store.updateProject(s.p.id, { status: 'active', deletionRequestedAt: nowIso() });
    expect(await runDigest(s.deps, new Date())).toBe(0);
    const empty = await createProject(s.store, { title: 'Empty', clientName: 'Z', kind: 'video' });
    for (const t of await s.store.listTasks(empty.id)) await s.store.deleteTask(empty.id, t.id);
    expect(await runDigest(s.deps, new Date())).toBe(0);
    expect(s.sent).toEqual([]);
  });

  it('does not count activity older than 7 days', async () => {
    const s = await withWork();
    expect(await runDigest(s.deps, new Date(Date.now() + 8 * 86_400_000))).toBe(1);
    const [a] = await s.store.listActivity(s.p.id, { type: 'digest', limit: 5 });
    expect(a!.meta.done).toBe('0');
  });

  it('tick runs the digest once per Thursday slot, again next week, and retries after a failure', async () => {
    const s = await withWork();
    const t1 = await tick(s.deps, new Date('2026-12-09T14:05:00Z')); // Wednesday
    expect(t1.digests).toBe(0);
    expect((await tick(s.deps, THU)).digests).toBe(1);
    expect((await tick(s.deps, new Date(THU.getTime() + 15_000))).digests).toBe(0); // same slot: locked
    expect((await tick(s.deps, new Date(THU.getTime() + 3 * 3600_000))).digests).toBe(0);
    expect((await tick(s.deps, new Date(THU.getTime() + 7 * 86_400_000))).digests).toBe(1); // next Thursday

    const boom = new Date('2026-12-24T14:05:00Z');
    const orig = s.store.listProjects.bind(s.store);
    s.store.listProjects = async () => {
      throw new Error('db down');
    };
    await expect(tick(s.deps, boom)).rejects.toThrow('db down');
    s.store.listProjects = orig;
    expect((await tick(s.deps, new Date(boom.getTime() + 15_000))).digests).toBe(1); // lock was released
  });

  it('the loop flushes due pushes and stop() waits for the running pass', async () => {
    const s = await setup();
    await s.store.enqueuePush({ id: 'psh_loop', projectId: s.p.id, kind: 'manual', important: true, link: '/x', vars: { text: 'hi' }, sendAfter: new Date(Date.now() - 1000).toISOString(), createdAt: nowIso() });
    const stop = startJobs({ store: s.store, notifier: s.notifier, log: silent }, 10);
    for (let i = 0; i < 100 && !s.sent.length; i++) await new Promise((r) => setTimeout(r, 10));
    await stop();
    expect(s.sent).toHaveLength(1);
    expect(await s.store.duePushes('9999', 10)).toEqual([]);
  });
});
