import { Activity, DEFAULT_PREFS, FileItem, Message, Milestone, ProjectOverview, Task } from '@vizo/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { addTask, fixture, makeApp, type H } from './helpers';

let h: H;
afterEach(() => h.app.close());
const P = (id: string) => `/v1/projects/${id}`;

describe('overview & tasks', () => {
  it('only shows client-visible tasks and summarises them', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const done = await addTask(h, f.p, { status: 'done', title: 'Kickoff' });
    const ov = ProjectOverview.parse((await h.call('GET', `${P(f.p.id)}/overview`, { token: f.token })).json());
    expect(ov.totalCount).toBe(3); // review + check + done; the internal one is invisible
    expect(ov.doneCount).toBe(1);
    expect(ov.lastDone[0]!.key).toBe(done.key);
    expect(ov.waitingOnMe.map((t) => t.id).sort()).toEqual([f.review.id, f.check.id].sort());
    expect(JSON.stringify(ov)).not.toContain(f.internal.id);

    const tasks = (await h.call('GET', `${P(f.p.id)}/tasks`, { token: f.token })).json<Array<Record<string, unknown>>>();
    expect(tasks.map((t) => t.id)).not.toContain(f.internal.id);
    for (const t of tasks) {
      Task.parse(t);
      expect(t).not.toHaveProperty('visibleToClient');
      expect(t).not.toHaveProperty('lastActor');
    }
  });

  it('starter tasks of a new project hide the internal ones', async () => {
    h = await makeApp();
    const { p, token } = await h.project('video');
    const all = await h.store.listTasks(p.id);
    const seen = (await h.call('GET', `${P(p.id)}/tasks`, { token })).json<unknown[]>();
    expect(all.some((t) => !t.visibleToClient)).toBe(true);
    expect(seen.length).toBe(all.filter((t) => t.visibleToClient).length);
  });
});

describe('POST /requests', () => {
  it('creates a pending request, idempotent by Idempotency-Key', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    const body = { title: 'Make the hero warmer', description: 'More cream tones' };
    const a = await h.call('POST', `${P(p.id)}/requests`, { token, body, idem: 'req-key-0001' });
    expect(a.statusCode).toBe(201);
    const t = Task.parse(a.json());
    expect(t).toMatchObject({ isRequest: true, requestState: 'pending', assignee: 'omar', status: 'todo' });
    const b = await h.call('POST', `${P(p.id)}/requests`, { token, body, idem: 'req-key-0001' });
    expect(b.json<{ id: string }>().id).toBe(t.id);
    expect((await h.store.listTasks(p.id)).filter((x) => x.isRequest)).toHaveLength(1);
    const c = await h.call('POST', `${P(p.id)}/requests`, { token, body, idem: 'req-key-0002' });
    expect(c.json<{ key: string }>().key).not.toBe(t.key);
    await new Promise((r) => setImmediate(r));
    expect(h.alerts.some((x) => x.subject.includes('New request'))).toBe(true);
    const acts = await h.store.listActivity(p.id, { type: 'request_created', limit: 10 });
    expect(acts).toHaveLength(2);
    expect(h.events.filter((e) => e.event === 'task:update')).toHaveLength(2);
  });

  it('requires a key and a valid body, and is rate limited', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    expect((await h.call('POST', `${P(p.id)}/requests`, { token, body: { title: 'abc' }, idem: false })).statusCode).toBe(400);
    for (const body of [{}, { title: 'ab' }, { title: 'x'.repeat(121) }, { title: 'okay title', description: 'x'.repeat(2001) }]) {
      expect((await h.call('POST', `${P(p.id)}/requests`, { token, body })).statusCode).toBe(400);
    }
  });

  it('is rate limited to 20 per hour', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    for (let i = 0; i < 20; i++) expect((await h.call('POST', `${P(p.id)}/requests`, { token, body: { title: `Request ${i}` } })).statusCode).toBe(201);
    expect((await h.call('POST', `${P(p.id)}/requests`, { token, body: { title: 'one too many' } })).statusCode).toBe(429);
  });
});

describe('POST /tasks/:id/actions', () => {
  const act = (id: string, token: string, taskId: string, body: unknown) => h.call('POST', `${P(id)}/tasks/${taskId}/actions`, { token, body, idem: false });

  it('approve: client_review -> done, once', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const r = await act(f.p.id, f.token, f.review.id, { action: 'approve' });
    expect(r.statusCode).toBe(200);
    expect(Task.parse(r.json()).status).toBe('done');
    expect((await act(f.p.id, f.token, f.review.id, { action: 'approve' })).statusCode).toBe(403); // already done
    const [a] = await h.store.listActivity(f.p.id, { type: 'task_completed', limit: 5 });
    expect(a).toMatchObject({ actor: 'client', refId: f.review.id });
    expect(h.events.some((e) => e.event === 'task:update')).toBe(true);
  });

  it('two simultaneous approves apply exactly once', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const rs = await Promise.all([1, 2, 3].map(() => act(f.p.id, f.token, f.review.id, { action: 'approve' })));
    expect(rs.map((r) => r.statusCode).sort()).toEqual([200, 403, 403]);
    expect(await h.store.listActivity(f.p.id, { type: 'task_completed', limit: 10 })).toHaveLength(1);
  });

  it('changes: needs a note, goes back to in_progress and posts the note in the task thread', async () => {
    h = await makeApp();
    const f = await fixture(h);
    expect((await act(f.p.id, f.token, f.review.id, { action: 'changes' })).statusCode).toBe(400);
    expect((await act(f.p.id, f.token, f.review.id, { action: 'changes', note: '   ' })).statusCode).toBe(400);
    expect((await act(f.p.id, f.token, f.review.id, { action: 'changes', note: 'x'.repeat(1001) })).statusCode).toBe(400);
    const r = await act(f.p.id, f.token, f.review.id, { action: 'changes', note: 'Logo is too small' });
    expect(Task.parse(r.json()).status).toBe('in_progress');
    const thread = await h.call('GET', `${P(f.p.id)}/messages?threadKind=task&threadId=${f.review.id}`, { token: f.token });
    expect(thread.json<Array<{ body: string; author: string }>>()).toMatchObject([{ body: 'Logo is too small', author: 'client' }]);
    expect(await h.store.listActivity(f.p.id, { type: 'task_moved', limit: 5 })).toHaveLength(1);
  });

  it.each([
    ['approve a todo task', 'check', { action: 'approve' }],
    ['request changes on a todo task', 'check', { action: 'changes', note: 'x' }],
  ] as const)('forbids: %s', async (_n, which, body) => {
    h = await makeApp();
    const f = await fixture(h);
    const r = await act(f.p.id, f.token, f[which].id, body);
    expect(r.statusCode).toBe(403);
    expect(h.err(r)).toBe('forbidden');
    expect((await h.store.getTask(f.p.id, f[which].id))!.status).toBe('todo');
  });

  it('forbids approving a request, a done task, or an in_progress task', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const req = await addTask(h, f.p, { isRequest: true, requestState: 'pending', status: 'client_review' });
    const prog = await addTask(h, f.p, { status: 'in_progress' });
    const done = await addTask(h, f.p, { status: 'done' });
    for (const t of [req, prog, done]) expect((await act(f.p.id, f.token, t.id, { action: 'approve' })).statusCode).toBe(403);
  });

  it('toggle_check: only the client\'s own checklist items, and not on a done task', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const ok = await act(f.p.id, f.token, f.check.id, { action: 'toggle_check', checklistId: 'c_client', done: true });
    expect(ok.statusCode).toBe(200);
    expect(Task.parse(ok.json()).checklist.find((c) => c.id === 'c_client')!.done).toBe(true);
    const off = await act(f.p.id, f.token, f.check.id, { action: 'toggle_check', checklistId: 'c_client', done: false });
    expect(Task.parse(off.json()).checklist.find((c) => c.id === 'c_client')!.done).toBe(false);
    expect((await act(f.p.id, f.token, f.check.id, { action: 'toggle_check', checklistId: 'c_omar', done: true })).statusCode).toBe(403);
    expect((await act(f.p.id, f.token, f.check.id, { action: 'toggle_check', checklistId: 'nope', done: true })).statusCode).toBe(404);
    const done = await addTask(h, f.p, { status: 'done', checklist: [{ id: 'cx', text: 'x', done: false, assignee: 'client' }] });
    expect((await act(f.p.id, f.token, done.id, { action: 'toggle_check', checklistId: 'cx', done: true })).statusCode).toBe(403);
    expect((await h.store.getTask(f.p.id, f.check.id))!.checklist.find((c) => c.id === 'c_omar')!.done).toBe(false);
  });

  it('rejects unknown actions and anything that would move a task elsewhere', async () => {
    h = await makeApp();
    const f = await fixture(h);
    for (const body of [{}, { action: 'delete' }, { action: 'move', status: 'done' }, { action: 'toggle_check' }, [], null]) {
      const r = await act(f.p.id, f.token, f.review.id, body);
      expect(r.statusCode, JSON.stringify(body)).toBe(400);
    }
    const text = await h.call('POST', `${P(f.p.id)}/tasks/${f.review.id}/actions`, { token: f.token, body: 'approve' as unknown as object, idem: false });
    expect([text.statusCode, h.err(text)]).toEqual([415, 'invalid']); // not JSON
    expect((await h.store.getTask(f.p.id, f.review.id))!.status).toBe('client_review');
    // extra keys are stripped, never honoured: an approve that also asks for 'todo' still only approves
    expect((await act(f.p.id, f.token, f.review.id, { action: 'approve', status: 'todo', assignee: 'client' })).statusCode).toBe(200);
    expect(await h.store.getTask(f.p.id, f.review.id)).toMatchObject({ status: 'done', assignee: 'omar' });
  });

  it('unknown and internal tasks are 404, bad ids are 400', async () => {
    h = await makeApp();
    const f = await fixture(h);
    expect((await act(f.p.id, f.token, 'tsk_nope', { action: 'approve' })).statusCode).toBe(404);
    expect((await act(f.p.id, f.token, f.internal.id, { action: 'approve' })).statusCode).toBe(404);
    expect((await act(f.p.id, f.token, 'bad..id', { action: 'approve' })).statusCode).toBe(400);
  });
});

describe('POST /milestones/:key/feedback', () => {
  const fb = (id: string, token: string, key: string, body: unknown) => h.call('POST', `${P(id)}/milestones/${key}/feedback`, { token, body, idem: false });

  it('approve advances the milestone, records the rating and activity', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    const r = await fb(p.id, token, 'brief', { type: 'approve', rating: 5, note: 'Great kickoff' });
    expect(r.statusCode).toBe(200);
    expect(Milestone.parse(r.json())).toMatchObject({ key: 'brief', status: 'done', rating: 5 });
    const after = (await h.store.getProject(p.id))!;
    expect(after.milestones.map((m) => m.status)).toEqual(['done', 'current', 'upcoming', 'upcoming', 'upcoming', 'upcoming']);
    expect(after.milestones[0]!.approvedAt).toBeTruthy();
    const [a] = await h.store.listActivity(p.id, { type: 'milestone_approved', limit: 5 });
    expect(Activity.parse(a).meta).toEqual({ milestone: 'brief', rating: '5' });
    expect((await h.call('GET', `${P(p.id)}/messages?threadKind=milestone&threadId=brief`, { token })).json<unknown[]>()).toHaveLength(1);
    await new Promise((r2) => setImmediate(r2));
    expect(h.alerts.some((x) => x.subject.includes('approved'))).toBe(true);
  });

  it('changes keeps the milestone current, requires a note, logs activity', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    expect((await fb(p.id, token, 'brief', { type: 'changes' })).statusCode).toBe(400);
    const r = await fb(p.id, token, 'brief', { type: 'changes', note: 'Please add pricing' });
    expect(Milestone.parse(r.json()).status).toBe('current');
    expect((await h.store.getProject(p.id))!.milestones[0]!.status).toBe('current');
    expect(await h.store.listActivity(p.id, { type: 'milestone_changes', limit: 5 })).toHaveLength(1);
  });

  it('is only possible on the current milestone; validates rating and key', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    expect((await fb(p.id, token, 'design', { type: 'approve' })).statusCode).toBe(409); // upcoming
    expect((await fb(p.id, token, 'brief', { type: 'approve', rating: 6 })).statusCode).toBe(400);
    expect((await fb(p.id, token, 'brief', { type: 'approve', rating: 0 })).statusCode).toBe(400);
    expect((await fb(p.id, token, 'launch', { type: 'approve' })).statusCode).toBe(400);
    expect((await fb(p.id, token, 'brief', { type: 'maybe' })).statusCode).toBe(400);
    expect((await fb(p.id, token, 'brief', { type: 'approve' })).statusCode).toBe(200);
    expect((await fb(p.id, token, 'brief', { type: 'approve' })).statusCode).toBe(409); // already approved
  });

  it('approving the last milestone delivers the project', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    await h.store.updateProject(p.id, { milestones: p.milestones.map((m, i) => ({ ...m, status: i < 5 ? 'done' : 'current' })) });
    expect((await fb(p.id, token, 'delivered', { type: 'approve', rating: 4 })).statusCode).toBe(200);
    expect((await h.store.getProject(p.id))!.status).toBe('delivered');
  });

  it('attachments must be uploaded files under the project prefix', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    const ghost = { key: `projects/${p.id}/00000000-0000-4000-8000-000000000000/ghost.png`, name: 'ghost.png', size: 10, type: 'image/png' };
    expect((await fb(p.id, token, 'brief', { type: 'changes', note: 'see', attachments: [ghost] })).statusCode).toBe(400);
    const up = await h.upload(token);
    const ok = await fb(p.id, token, 'brief', { type: 'changes', note: 'see', attachments: [{ key: up.key, name: up.name, size: up.size, type: up.type }] });
    expect(ok.statusCode).toBe(200);
  });
});

describe('files', () => {
  it('addFile verifies the upload, dedupes by key, versions by name, lists with signed urls', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    const up = await h.upload(token, { name: 'logo.png', size: 700 });
    const file = { key: up.key, name: 'logo.png', size: 700, type: 'image/png', milestoneKey: 'design' };
    const wrongSize = await h.call('POST', `${P(p.id)}/files`, { token, body: { ...file, size: 701 }, idem: false });
    expect(wrongSize.statusCode).toBe(400);
    const a = await h.call('POST', `${P(p.id)}/files`, { token, body: file, idem: false });
    expect(a.statusCode).toBe(201);
    const item = FileItem.parse(a.json());
    expect(item).toMatchObject({ uploadedBy: 'client', kind: 'upload', version: 1, milestoneKey: 'design' });
    expect(item.url).toContain('get');
    expect(item.thumbUrl).toBe(item.url); // images get a thumb
    const again = await h.call('POST', `${P(p.id)}/files`, { token, body: file, idem: false });
    expect(again.json<{ id: string }>().id).toBe(item.id);
    const up2 = await h.upload(token, { name: 'logo.png', size: 700 });
    const v2 = await h.call('POST', `${P(p.id)}/files`, { token, body: { ...file, key: up2.key }, idem: false });
    expect(v2.json<{ version: number }>().version).toBe(2);
    const pdf = await h.upload(token, { name: 'brief.pdf', type: 'application/pdf', size: 90 });
    await h.call('POST', `${P(p.id)}/files`, { token, body: { key: pdf.key, name: 'brief.pdf', size: 90, type: 'application/pdf' }, idem: false });

    const list = (await h.call('GET', `${P(p.id)}/files`, { token })).json<Array<{ name: string; thumbUrl?: string; version: number }>>();
    expect(list.map((x) => FileItem.parse(x).name)).toEqual(['brief.pdf', 'logo.png', 'logo.png']);
    expect(list[0]!.thumbUrl).toBeUndefined();
    expect(await h.store.listActivity(p.id, { type: 'file_uploaded', limit: 10 })).toHaveLength(3);
  });

  it('rejects keys outside the project prefix or never uploaded', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    const base = { name: 'a.png', size: 10, type: 'image/png' };
    h.storage.put(`projects/${p.id}x/00000000-0000-4000-8000-000000000000/a.png`, 10, 'image/png');
    h.storage.put('briefs/00000000-0000-4000-8000-000000000000/a.png', 10, 'image/png');
    for (const key of [
      `projects/${p.id}x/00000000-0000-4000-8000-000000000000/a.png`,
      'briefs/00000000-0000-4000-8000-000000000000/a.png',
      `projects/${p.id}/../other/a.png`,
      `projects/${p.id}/00000000-0000-4000-8000-000000000000/../../x.png`,
      `projects/${p.id}/00000000-0000-4000-8000-000000000000/ghost.png`,
      '',
    ]) {
      const r = await h.call('POST', `${P(p.id)}/files`, { token, body: { ...base, key }, idem: false });
      expect(r.statusCode, key).toBe(400);
    }
  });
});

describe('messages', () => {
  const send = (id: string, token: string, body: object) => h.call('POST', `${P(id)}/messages`, { token, body: { clientMsgId: 'cmid-' + Math.random().toString(36).slice(2, 12), body: 'hello', ...body }, idem: false });

  it('is idempotent by clientMsgId', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    const body = { clientMsgId: 'client-msg-0001', body: 'Hi Omar' };
    const a = await h.call('POST', `${P(p.id)}/messages`, { token, body, idem: false });
    const b = await h.call('POST', `${P(p.id)}/messages`, { token, body, idem: false });
    expect([a.statusCode, b.statusCode]).toEqual([201, 201]);
    expect(Message.parse(a.json()).id).toBe(b.json<{ id: string }>().id);
    expect((await h.call('GET', `${P(p.id)}/messages`, { token })).json<unknown[]>()).toHaveLength(1);
    expect(h.events.filter((e) => e.event === 'message:new')).toHaveLength(1);
    const par = await Promise.all(Array.from({ length: 4 }, () => h.call('POST', `${P(p.id)}/messages`, { token, body: { clientMsgId: 'client-msg-0002', body: 'race' }, idem: false })));
    expect(new Set(par.map((r) => r.json<{ id: string }>().id)).size).toBe(1);
    expect((await h.call('GET', `${P(p.id)}/messages`, { token })).json<unknown[]>()).toHaveLength(2);
  });

  it('pages newest-first with before/limit without gaps or repeats', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    const ids: string[] = [];
    for (let i = 0; i < 7; i++) ids.push((await send(p.id, token, { body: `m${i}` })).json<{ id: string }>().id);
    const page1 = (await h.call('GET', `${P(p.id)}/messages?limit=3`, { token })).json<Array<{ id: string; createdAt: string }>>();
    expect(page1.map((m) => m.id)).toEqual([ids[6], ids[5], ids[4]]);
    const page2 = (await h.call('GET', `${P(p.id)}/messages?limit=3&before=${encodeURIComponent(page1[2]!.createdAt)}`, { token })).json<Array<{ id: string; createdAt: string }>>();
    expect(page2.map((m) => m.id)).toEqual([ids[3], ids[2], ids[1]]);
    const page3 = (await h.call('GET', `${P(p.id)}/messages?limit=3&before=${encodeURIComponent(page2[2]!.createdAt)}`, { token })).json<unknown[]>();
    expect(page3).toHaveLength(1);
    for (const bad of ['limit=0', 'limit=101', 'limit=abc', 'before=yesterday', 'threadKind=task', 'threadId=x', 'threadKind=nope&threadId=x']) {
      expect((await h.call('GET', `${P(p.id)}/messages?${bad}`, { token })).statusCode, bad).toBe(400);
    }
  });

  it('keeps thread messages out of #general and validates thread parents', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const m = await send(f.p.id, f.token, { body: 'on the task', threadParent: { kind: 'task', id: f.review.id } });
    expect(m.statusCode).toBe(201);
    expect((await h.call('GET', `${P(f.p.id)}/messages`, { token: f.token })).json<unknown[]>()).toHaveLength(0);
    expect((await h.call('GET', `${P(f.p.id)}/messages?threadKind=task&threadId=${f.review.id}`, { token: f.token })).json<unknown[]>()).toHaveLength(1);
    expect((await send(f.p.id, f.token, { threadParent: { kind: 'task', id: 'tsk_none' } })).statusCode).toBe(404);
    expect((await send(f.p.id, f.token, { threadParent: { kind: 'task', id: f.internal.id } })).statusCode).toBe(404);
    expect((await send(f.p.id, f.token, { threadParent: { kind: 'milestone', id: 'design' } })).statusCode).toBe(201);
    expect((await send(f.p.id, f.token, { threadParent: { kind: 'milestone', id: 'launch' } })).statusCode).toBe(404);
    expect((await send(f.p.id, f.token, { threadParent: { kind: 'message', id: 'msg_none' } })).statusCode).toBe(404);
    expect((await send(f.p.id, f.token, { threadParent: { kind: 'file', id: 'fil_none' } })).statusCode).toBe(404);
    expect(await h.store.listActivity(f.p.id, { type: 'comment_added', limit: 10 })).toHaveLength(2);
  });

  it('validates the body, mentions, pins and attachments', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    for (const bad of [{ body: '' }, { body: '   ' }, { body: 'x'.repeat(4001) }, { clientMsgId: 'short' }, { mentions: ['admin'] }, { attachments: Array(4).fill({ key: 'k', name: 'n', size: 1, type: 'image/png' }) }, { pin: { fileId: 'x', n: 0 } }, { pin: { fileId: 'x', n: 1, x: 2 } }]) {
      expect((await send(p.id, token, bad)).statusCode, JSON.stringify(bad)).toBe(400);
    }
    const m = (await send(p.id, token, { body: 'hey @omar can you check?' })).json<{ mentions: string[] }>();
    expect(m.mentions).toEqual(['omar']);
    await new Promise((r) => setImmediate(r));
    expect(h.alerts.some((a) => a.subject.startsWith('@omar'))).toBe(true);
    expect((await send(p.id, token, { pin: { fileId: 'fil_none', n: 1, x: 0.5, y: 0.5 } })).statusCode).toBe(400);

    const up = await h.upload(token);
    const okFile = await h.call('POST', `${P(p.id)}/files`, { token, body: { key: up.key, name: up.name, size: up.size, type: up.type }, idem: false });
    const fileId = okFile.json<{ id: string }>().id;
    const pinned = await send(p.id, token, { pin: { fileId, n: 1, x: 0.25, y: 0.75 }, attachments: [{ key: up.key, name: up.name, size: up.size, type: up.type }] });
    expect(pinned.statusCode).toBe(201);
    expect(Message.parse(pinned.json()).pin).toMatchObject({ fileId, n: 1 });
    const ghost = { key: `projects/${p.id}/00000000-0000-4000-8000-000000000000/ghost.png`, name: 'g.png', size: 10, type: 'image/png' };
    expect((await send(p.id, token, { attachments: [ghost] })).statusCode).toBe(400);
  });

  it('toggles reactions, resolves, and broadcasts updates', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    const m = (await send(p.id, token, { body: 'react to me' })).json<{ id: string }>();
    const react = (emoji: string) => h.call('POST', `${P(p.id)}/messages/${m.id}/reactions`, { token, body: { emoji }, idem: false });
    expect(Message.parse((await react('👍')).json()).reactions).toEqual([{ emoji: '👍', by: ['client'] }]);
    expect((await react('❤️')).json<{ reactions: unknown[] }>().reactions).toHaveLength(2);
    expect((await react('👍')).json<{ reactions: Array<{ emoji: string }> }>().reactions.map((r) => r.emoji)).toEqual(['❤️']);
    for (const bad of ['', 'abc', '👍'.repeat(5), '<script>']) expect((await react(bad)).statusCode, bad).toBe(400);
    const res = (resolved: boolean) => h.call('POST', `${P(p.id)}/messages/${m.id}/resolve`, { token, body: { resolved }, idem: false });
    expect((await res(true)).json<{ resolved: boolean }>().resolved).toBe(true);
    expect((await res(false)).json<{ resolved: boolean }>().resolved).toBe(false);
    expect((await h.call('POST', `${P(p.id)}/messages/${m.id}/resolve`, { token, body: { resolved: 'yes' }, idem: false })).statusCode).toBe(400);
    expect((await h.call('POST', `${P(p.id)}/messages/msg_none/reactions`, { token, body: { emoji: '👍' }, idem: false })).statusCode).toBe(404);
    expect(h.events.filter((e) => e.event === 'message:update').length).toBe(5);
  });

  it('tracks unread per role and seen receipts', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    const admin = await h.adminToken();
    const unread = async () => (await h.call('GET', `${P(p.id)}/overview`, { token })).json<{ project: { unread: { chat: number } } }>().project.unread.chat;
    const omarSays = (body: string, extra: object = {}) => h.call('POST', `/v1/admin/projects/${p.id}/messages`, { token: admin, body: { clientMsgId: 'omar-' + Math.random().toString(36).slice(2, 12), body, ...extra }, idem: false });
    await omarSays('one');
    await omarSays('two');
    const t = await omarSays('in thread', { threadParent: { kind: 'milestone', id: 'brief' } });
    expect(t.statusCode).toBe(201);
    expect(await unread()).toBe(3);

    await h.call('POST', `${P(p.id)}/read`, { token, body: {}, idem: false });
    expect(await unread()).toBe(1); // the thread message is still unread
    expect(h.events.some((e) => e.event === 'seen' && (e.payload as { threadKey: string }).threadKey === 'general')).toBe(true);
    await h.call('POST', `${P(p.id)}/read`, { token, body: { threadKind: 'milestone', threadId: 'brief' }, idem: false });
    expect(await unread()).toBe(0);

    const mine = (await send(p.id, token, { body: 'client msg' })).json<{ id: string; seenByOther: boolean }>();
    expect(mine.seenByOther).toBe(false);
    const list = () => h.call('GET', `${P(p.id)}/messages`, { token }).then((r) => r.json<Array<{ id: string; seenByOther: boolean }>>());
    expect((await list())[0]!.seenByOther).toBe(false);
    await h.call('POST', `/v1/admin/projects/${p.id}/read`, { token: admin, body: {}, idem: false });
    expect((await list()).find((m) => m.id === mine.id)!.seenByOther).toBe(true);

    for (const bad of [{ threadKind: 'task' }, { threadId: 'x' }, { threadKind: 'nope', threadId: 'x' }]) {
      expect((await h.call('POST', `${P(p.id)}/read`, { token, body: bad, idem: false })).statusCode, JSON.stringify(bad)).toBe(400);
    }
  });

  it('the task board counts as unread until opened (own changes never count)', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const unread = async () => (await h.call('GET', `${P(f.p.id)}/overview`, { token: f.token })).json<{ project: { unread: { tasks: number } } }>().project.unread.tasks;
    expect(await unread()).toBe(2); // review + check; the internal one never counts
    await h.call('POST', `${P(f.p.id)}/read`, { token: f.token, body: { threadKind: 'tasks' }, idem: false });
    expect(await unread()).toBe(0);
    await h.call('POST', `${P(f.p.id)}/tasks/${f.review.id}/actions`, { token: f.token, body: { action: 'approve' }, idem: false });
    expect(await unread()).toBe(0); // my own action
    await new Promise((r) => setTimeout(r, 5));
    await h.call('POST', `/v1/admin/projects/${f.p.id}/tasks/${f.check.id}/move`, { token: await h.adminToken(), body: { status: 'in_progress' }, idem: false });
    expect(await unread()).toBe(1);
  });
});

describe('activity', () => {
  it('filters by type and pages newest-first', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const run = (body: object) => h.call('POST', `${P(f.p.id)}/requests`, { token: f.token, body });
    for (let i = 0; i < 4; i++) await run({ title: `Request number ${i}` });
    await h.call('POST', `${P(f.p.id)}/tasks/${f.review.id}/actions`, { token: f.token, body: { action: 'approve' }, idem: false });
    const all = (await h.call('GET', `${P(f.p.id)}/activity`, { token: f.token })).json<Array<{ id: string; createdAt: string; type: string }>>();
    all.forEach((a) => Activity.parse(a));
    expect(all).toHaveLength(5);
    expect(all[0]!.type).toBe('task_completed');
    const typed = (await h.call('GET', `${P(f.p.id)}/activity?type=request_created`, { token: f.token })).json<unknown[]>();
    expect(typed).toHaveLength(4);
    const p1 = (await h.call('GET', `${P(f.p.id)}/activity?limit=2`, { token: f.token })).json<Array<{ id: string; createdAt: string }>>();
    const p2 = (await h.call('GET', `${P(f.p.id)}/activity?limit=2&before=${encodeURIComponent(p1[1]!.createdAt)}`, { token: f.token })).json<Array<{ id: string }>>();
    expect([...p1, ...p2].map((a) => a.id)).toEqual(all.slice(0, 4).map((a) => a.id));
    for (const bad of ['type=nope', 'limit=0', 'limit=500', 'before=x']) expect((await h.call('GET', `${P(f.p.id)}/activity?${bad}`, { token: f.token })).statusCode).toBe(400);
  });
});

describe('prefs, devices, deletion', () => {
  it('prefs: defaults, update, validation', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    expect((await h.call('GET', `${P(p.id)}/prefs`, { token })).json()).toEqual(DEFAULT_PREFS);
    const next = { level: 'all', digest: false, quietHours: { enabled: true, from: '23:00', to: '07:30' } };
    expect((await h.call('PUT', `${P(p.id)}/prefs`, { token, body: next })).json()).toEqual(next);
    expect((await h.call('GET', `${P(p.id)}/prefs`, { token })).json()).toEqual(next);
    for (const bad of [{ ...next, level: 'loud' }, { ...next, digest: 'yes' }, { ...next, quietHours: { enabled: true, from: '25:00', to: '07:00' } }, { ...next, quietHours: { enabled: true, from: '22:00', to: '07:61' } }, { level: 'all' }]) {
      expect((await h.call('PUT', `${P(p.id)}/prefs`, { token, body: bad })).statusCode, JSON.stringify(bad)).toBe(400);
    }
    expect((await h.call('GET', `${P(p.id)}/prefs`, { token })).json()).toEqual(next);
  });

  it('devices: registers an FCM token for the project; validates', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    const dev = { token: 'fcm-token-abcdef1234567890', projectId: p.id, locale: 'ar', platform: 'android' };
    expect((await h.call('POST', '/v1/devices', { token, body: dev, idem: false })).statusCode).toBe(204);
    expect((await h.call('POST', '/v1/devices', { token, body: dev, idem: false })).statusCode).toBe(204);
    expect(await h.store.listDevices(p.id)).toMatchObject([{ token: dev.token, locale: 'ar' }]);
    expect((await h.call('POST', '/v1/devices', { body: dev, idem: false })).statusCode).toBe(401);
    for (const bad of [{ ...dev, token: 'short' }, { ...dev, platform: 'ios' }, { ...dev, locale: 'fr' }, { ...dev, token: 'x'.repeat(4097) }]) {
      expect((await h.call('POST', '/v1/devices', { token, body: bad, idem: false })).statusCode).toBe(400);
    }
  });

  it('DELETE /me flags the project, audits, revokes tokens, devices and sockets', async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    await h.device(p.id);
    const r = await h.call('DELETE', `${P(p.id)}/me`, { token });
    expect(r.statusCode).toBe(204);
    const after = (await h.store.getProject(p.id))!;
    expect(after.deletionRequestedAt).toBeTruthy();
    expect(await h.store.listDevices(p.id)).toEqual([]);
    const [audit] = await h.store.listActivity(p.id, { limit: 5 });
    expect(audit!.meta).toEqual({ kind: 'deletion' });
    expect((await h.call('GET', `${P(p.id)}/overview`, { token })).statusCode).toBe(401); // old token dead
    expect((await h.call('POST', '/v1/projects/link', { body: { code: p.code }, idem: false })).statusCode).toBe(404); // cannot re-link
    await new Promise((r2) => setImmediate(r2));
    expect(h.alerts.some((a) => a.subject.startsWith('Deletion requested'))).toBe(true);
  });
});
