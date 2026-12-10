/**
 * The mobile app's real HTTP client (`createHttpApi` from @vizo/shared) driven against this server through app.inject.
 * Every VizoApi method is called, and every response is parsed with the shared Zod schemas, so the server can't
 * drift from the contract the app compiles against.
 */
import {
  Activity,
  ApiError,
  BriefReceipt,
  type BriefInput,
  FileItem,
  LinkResult,
  Message,
  Milestone,
  NotificationPrefs,
  ProjectOverview,
  Task,
  UploadTicket,
  createHttpApi,
  type VizoApi,
} from '@vizo/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { addTask, makeApp, type H } from './helpers';

let h: H;
afterEach(() => h.app.close());

/** fetch -> Fastify inject */
const bridge =
  (): typeof fetch =>
  async (input, init) => {
    const u = new URL(String(input));
    const res = await h.app.inject({
      method: (init?.method ?? 'GET') as 'GET',
      url: u.pathname + u.search,
      headers: init?.headers as Record<string, string>,
      payload: init?.body as string | undefined,
    });
    return new Response(res.statusCode === 204 ? null : res.payload, { status: res.statusCode, headers: { 'content-type': String(res.headers['content-type'] ?? '') } });
  };

function client(extra: { onUnauthorized?: (id: string) => void; fetchImpl?: typeof fetch } = {}) {
  const tokens = new Map<string, string>();
  const called = new Set<string>();
  const real = createHttpApi({ baseUrl: 'http://api.test/', getToken: (id) => tokens.get(id) ?? null, fetchImpl: extra.fetchImpl ?? bridge(), onUnauthorized: extra.onUnauthorized });
  const api = new Proxy(real, {
    get: (t, k: string) => {
      called.add(k);
      return t[k as keyof VizoApi];
    },
  });
  return { api, tokens, called, all: Object.keys(real).sort() };
}

describe('VizoApi over HTTP', () => {
  it('every method works end to end and returns schema-valid data', async () => {
    h = await makeApp();
    const { api, tokens, called, all } = client();

    /* ── public: brief + uploads + link ── */
    const ticket = UploadTicket.parse(await api.presignUpload({ name: 'brief.pdf', type: 'application/pdf', size: 2048, purpose: 'brief' }));
    expect(ticket.key).toMatch(/^briefs\//);
    h.storage.put(ticket.key, 2048, 'application/pdf');
    const input: BriefInput = { service: 'website', budget: '500-1000', deadline: '2weeks', name: 'Fatima', details: 'A bakery site', files: [{ key: ticket.key, name: 'brief.pdf', size: 2048, type: 'application/pdf' }], locale: 'ar' };
    const receipt = BriefReceipt.parse(await api.createBrief(input, 'brief-contract-0001'));
    expect(BriefReceipt.parse(await api.createBrief(input, 'brief-contract-0001'))).toEqual(receipt); // idempotent retry
    expect(await h.store.listBriefs({ limit: 10 })).toHaveLength(1);

    const { p } = await h.project('website', 'Al Fanar');
    const link = LinkResult.parse(await api.linkProject(`${p.code.slice(0, 3).toLowerCase()} ${p.code.slice(3)}`));
    expect(link.project.id).toBe(p.id);
    tokens.set(p.id, link.token);
    await h.store.updateProject(p.id, {}); // no-op write: tokens stay valid

    /* ── overview + tasks ── */
    const review = await addTask(h, p, { status: 'client_review', title: 'Hero design' });
    const todo = await addTask(h, p, { title: 'Send logo', assignee: 'client', checklist: [{ id: 'c1', text: 'Logo', done: false, assignee: 'client' }] });
    const ov = ProjectOverview.parse(await api.getOverview(p.id));
    expect(ov.project.id).toBe(p.id);
    expect(ov.waitingOnMe.map((t) => t.id)).toEqual(expect.arrayContaining([review.id, todo.id]));
    const tasks = z.array(Task).parse(await api.listTasks(p.id));
    expect(tasks.length).toBeGreaterThanOrEqual(2);

    const req = Task.parse(await api.createRequest(p.id, { title: 'Warmer hero colours', description: 'cream' }, 'req-contract-0001'));
    expect(req).toMatchObject({ isRequest: true, requestState: 'pending' });
    expect(Task.parse(await api.createRequest(p.id, { title: 'Warmer hero colours', description: 'cream' }, 'req-contract-0001')).id).toBe(req.id);

    expect(Task.parse(await api.taskAction(p.id, todo.id, { action: 'toggle_check', checklistId: 'c1', done: true })).checklist[0]!.done).toBe(true);
    expect(Task.parse(await api.taskAction(p.id, review.id, { action: 'changes', note: 'Bigger logo' })).status).toBe('in_progress');
    await h.store.updateTask(p.id, review.id, { status: 'client_review' });
    expect(Task.parse(await api.taskAction(p.id, review.id, { action: 'approve' })).status).toBe('done');

    /* ── milestone feedback ── */
    expect(Milestone.parse(await api.submitFeedback(p.id, 'brief', { type: 'approve', rating: 5, note: 'Smooth start' }))).toMatchObject({ key: 'brief', status: 'done', rating: 5 });
    expect(Milestone.parse(await api.submitFeedback(p.id, 'discovery', { type: 'changes', note: 'Add Arabic pages' })).status).toBe('current');

    /* ── files ── */
    const pt = UploadTicket.parse(await api.presignUpload({ name: 'logo.png', type: 'image/png', size: 900, purpose: 'project' }, p.id));
    expect(pt.key.startsWith(`projects/${p.id}/`)).toBe(true);
    h.storage.put(pt.key, 900, 'image/png');
    const file = FileItem.parse(await api.addFile(p.id, { key: pt.key, name: 'logo.png', size: 900, type: 'image/png', milestoneKey: 'design' }));
    expect(file).toMatchObject({ uploadedBy: 'client', kind: 'upload' });
    expect(z.array(FileItem).parse(await api.listFiles(p.id)).map((f) => f.id)).toEqual([file.id]);

    /* ── chat ── */
    const m1 = Message.parse(await api.sendMessage(p.id, { clientMsgId: 'contract-msg-0001', body: 'Hello @omar', threadParent: null, attachments: [], mentions: [] }));
    expect(m1.mentions).toEqual(['omar']);
    const m2 = Message.parse(await api.sendMessage(p.id, { clientMsgId: 'contract-msg-0002', body: 'On the task', threadParent: { kind: 'task', id: todo.id }, attachments: [], mentions: [] }));
    expect(z.array(Message).parse(await api.listMessages(p.id)).map((m) => m.id)).toEqual([m1.id]);
    expect(z.array(Message).parse(await api.listMessages(p.id, { threadKind: 'task', threadId: todo.id, limit: 10 })).map((m) => m.id)).toEqual([m2.id]);
    expect(z.array(Message).parse(await api.listMessages(p.id, { before: m1.createdAt, limit: 5 }))).toEqual([]);
    expect(Message.parse(await api.react(p.id, m1.id, '👍')).reactions).toEqual([{ emoji: '👍', by: ['client'] }]);
    expect(Message.parse(await api.setResolved(p.id, m1.id, true)).resolved).toBe(true);
    expect(await api.markRead(p.id)).toBeUndefined();
    expect(await api.markRead(p.id, { threadKind: 'task', threadId: todo.id })).toBeUndefined();
    expect(await api.markRead(p.id, { threadKind: 'tasks' })).toBeUndefined();

    /* ── activity, prefs, devices ── */
    const acts = z.array(Activity).parse(await api.listActivity(p.id));
    expect(acts.map((a) => a.type)).toEqual(expect.arrayContaining(['request_created', 'task_completed', 'milestone_approved', 'file_uploaded']));
    expect(z.array(Activity).parse(await api.listActivity(p.id, { type: 'milestone_changes', limit: 5 }))).toHaveLength(1);

    const prefs = NotificationPrefs.parse(await api.getPrefs(p.id));
    expect(prefs.level).toBe('mentions');
    const next = { level: 'all', digest: false, quietHours: { enabled: false, from: '21:00', to: '07:00' } } as const;
    expect(NotificationPrefs.parse(await api.setPrefs(p.id, next))).toEqual(next);
    expect(NotificationPrefs.parse(await api.getPrefs(p.id))).toEqual(next);

    expect(await api.registerDevice({ token: 'fcm-token-contract-123456', projectId: p.id, locale: 'ar', platform: 'android' })).toBeUndefined();
    expect(await h.store.listDevices(p.id)).toHaveLength(1);

    /* ── privacy ── */
    expect(await api.requestDeletion(p.id)).toBeUndefined();
    await expect(api.getOverview(p.id)).rejects.toMatchObject({ code: 'unauthorized', status: 401 });

    expect([...called].sort()).toEqual(all); // nothing in VizoApi went untested
    expect(all).toHaveLength(20);
  });

  it('maps HTTP errors to the shared ApiError codes', async () => {
    h = await makeApp();
    const unauthorized: string[] = [];
    const { api, tokens } = client({ onUnauthorized: (id) => unauthorized.push(id) });
    const f = await h.project();
    tokens.set(f.p.id, f.token);
    const err = async (p: Promise<unknown>) => {
      const e = await p.then(() => null, (x: unknown) => x);
      expect(e).toBeInstanceOf(ApiError);
      return e as ApiError;
    };

    expect(await err(api.linkProject('ZZZZZZ'))).toMatchObject({ code: 'not_found', status: 404, retryable: false });
    expect(await err(api.createRequest(f.p.id, { title: 'ab' }, 'req-contract-0002'))).toMatchObject({ code: 'invalid', status: 400 });
    const t = await addTask(h, f.p, {});
    expect(await err(api.taskAction(f.p.id, t.id, { action: 'approve' }))).toMatchObject({ code: 'forbidden', status: 403 });
    expect(await err(api.taskAction(f.p.id, 'tsk_nope', { action: 'approve' }))).toMatchObject({ code: 'not_found' });
    expect(await err(api.submitFeedback(f.p.id, 'design', { type: 'approve' }))).toMatchObject({ code: 'conflict', status: 409 });
    expect(await err(api.createRequest(f.p.id, { title: 'Big one', description: 'x'.repeat(120_000) }, 'req-contract-0003'))).toMatchObject({ code: 'too_large', status: 413 });
    expect(await err(api.createBrief({ service: 'website', budget: 'unsure', deadline: 'asap', locale: 'en' }, 'short'))).toMatchObject({ code: 'invalid' }); // Idempotency-Key too short

    tokens.delete(f.p.id);
    expect(await err(api.getOverview(f.p.id))).toMatchObject({ code: 'unauthorized', status: 401 });
    expect(unauthorized).toEqual([f.p.id]);

    for (let i = 0; i < 12; i++) await api.linkProject('ZZZZZZ').catch(() => undefined);
    expect(await err(api.linkProject('ZZZZZZ'))).toMatchObject({ code: 'rate_limited', status: 429, retryable: true });
  });

  it('turns network failures into a retryable offline error', async () => {
    h = await makeApp();
    const { api } = client({ fetchImpl: () => Promise.reject(new TypeError('network down')) });
    const e = await api.linkProject('ABCDEF').catch((x: unknown) => x);
    expect(e).toMatchObject({ code: 'offline', retryable: true });
  });
});
