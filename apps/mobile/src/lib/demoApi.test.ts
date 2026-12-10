import { ApiError, DEMO_CODE, DEMO_PROJECT_ID as P, type ErrorCode, type VizoApi } from '@vizo/shared';
import { createDemoApi } from './demoApi';

const NOW = new Date('2026-12-09T10:00:00Z');
let api: VizoApi;
beforeEach(() => {
  api = createDemoApi('en', NOW);
});

/** resolves to the ApiError code, or 'ok' */
const outcome = (p: Promise<unknown>) => p.then((): ErrorCode | 'ok' => 'ok', (e: unknown) => (e as ApiError).code);

describe('demo api mirrors the server rules', () => {
  it('links BAKE24 (forgiving input) and refuses anything else', async () => {
    const r = await api.linkProject(' bake-24 ');
    expect(r.project.code).toBe(DEMO_CODE);
    expect(r.token).toBeTruthy();
    expect(await outcome(api.linkProject('ZZZZZZ'))).toBe('not_found');
    expect(await outcome(api.getOverview('someone-elses-project'))).toBe('not_found');
  });

  it('task approve / changes only from client_review', async () => {
    expect(await outcome(api.taskAction(P, 'tsk_3', { action: 'approve' }))).toBe('forbidden'); // in_progress
    expect(await outcome(api.taskAction(P, 'tsk_10', { action: 'approve' }))).toBe('forbidden'); // a request
    expect(await outcome(api.taskAction(P, 'tsk_2', { action: 'changes', note: '' }))).toBe('invalid');

    const before = (await api.getOverview(P)).doneCount;
    const done = await api.taskAction(P, 'tsk_2', { action: 'approve' }); // client_review
    expect(done.status).toBe('done');
    expect((await api.getOverview(P)).doneCount).toBe(before + 1);
    expect(await outcome(api.taskAction(P, 'tsk_2', { action: 'approve' }))).toBe('forbidden'); // already done
  });

  it('"request changes" moves the task back to in_progress and records the note in its thread', async () => {
    const t = await api.taskAction(P, 'tsk_2', { action: 'changes', note: 'Bigger logo please' });
    expect(t.status).toBe('in_progress');
    const thread = await api.listMessages(P, { threadKind: 'task', threadId: 'tsk_2' });
    expect(thread[0]).toMatchObject({ body: 'Bigger logo please', author: 'client' });
  });

  it('the client may only tick checklist items assigned to the client', async () => {
    const ok = await api.taskAction(P, 'tsk_1', { action: 'toggle_check', checklistId: 'c2', done: true });
    expect(ok.checklist.find((c) => c.id === 'c2')?.done).toBe(true);
    expect(await outcome(api.taskAction(P, 'tsk_3', { action: 'toggle_check', checklistId: 'c3', done: true }))).toBe('forbidden');
    expect(await outcome(api.taskAction(P, 'tsk_1', { action: 'toggle_check', checklistId: 'nope', done: true }))).toBe('not_found');
  });

  it("milestone 'approve' advances to the next milestone and records the rating", async () => {
    const m = await api.submitFeedback(P, 'design', { type: 'approve', rating: 4 });
    expect(m).toMatchObject({ key: 'design', status: 'done', rating: 4 });
    const { project } = await api.getOverview(P);
    expect(project.milestones.find((x) => x.key === 'build')?.status).toBe('current');
    expect(await outcome(api.submitFeedback(P, 'design', { type: 'approve' }))).toBe('conflict'); // no longer current
    expect(await outcome(api.submitFeedback(P, 'build', { type: 'changes' }))).toBe('invalid'); // note required
  });

  it('requests are idempotent by idempotencyKey', async () => {
    const a = await api.createRequest(P, { title: 'Add a gallery' }, 'key-1');
    const b = await api.createRequest(P, { title: 'Add a gallery' }, 'key-1');
    expect(b.id).toBe(a.id);
    expect(a).toMatchObject({ isRequest: true, requestState: 'pending', assignee: 'omar' });
    expect((await api.listTasks(P)).filter((t) => t.title === 'Add a gallery')).toHaveLength(1);
    expect(await outcome(api.createRequest(P, { title: 'x' }, 'key-2'))).toBe('invalid');
  });

  it('sendMessage is idempotent by clientMsgId', async () => {
    const m = { clientMsgId: 'client-msg-0001', body: 'Hello @omar', threadParent: null };
    const a = await api.sendMessage(P, m);
    const b = await api.sendMessage(P, m);
    expect(b.id).toBe(a.id);
    expect(a.mentions).toEqual(['omar']);
    expect((await api.listMessages(P)).filter((x) => x.clientMsgId === m.clientMsgId)).toHaveLength(1);
    expect(await outcome(api.sendMessage(P, { ...m, clientMsgId: 'client-msg-0002', threadParent: { kind: 'task', id: 'nope' } }))).toBe('not_found');
  });

  it('reactions toggle', async () => {
    const react = async () => (await api.react(P, 'msg_5', '✅')).reactions.find((r) => r.emoji === '✅')?.by;
    expect(await react()).toEqual(['client']);
    expect(await react()).toBeUndefined(); // toggled off → reaction disappears
    expect((await api.react(P, 'msg_5', '👍')).reactions.find((r) => r.emoji === '👍')?.by).toEqual(['omar', 'client']);
  });

  it('listMessages pages newest-first with an exclusive cursor and keeps threads separate', async () => {
    const first = await api.listMessages(P, { limit: 2 });
    const next = await api.listMessages(P, { limit: 2, before: first[1]!.createdAt });
    expect(first.map((m) => m.id)).toEqual(['msg_6', 'msg_5']);
    expect(next.map((m) => m.id)).toEqual(['msg_4', 'msg_3']);
    expect((await api.listMessages(P, { threadKind: 'task', threadId: 'tsk_2' })).map((m) => m.id)).toEqual(['msg_9', 'msg_8', 'msg_7']);
    expect(await outcome(api.listMessages(P, { threadKind: 'task' }))).toBe('invalid');
  });

  it('markRead zeroes unread; prefs persist in memory; deletion is a no-op', async () => {
    expect((await api.getOverview(P)).project.unread).toEqual({ chat: 2, tasks: 1 });
    await api.markRead(P);
    expect((await api.getOverview(P)).project.unread).toEqual({ chat: 0, tasks: 0 });

    const prefs = { level: 'none' as const, digest: false, quietHours: { enabled: false, from: '21:00', to: '07:00' } };
    await api.setPrefs(P, prefs);
    expect(await api.getPrefs(P)).toEqual(prefs);
    expect(await outcome(api.setPrefs(P, { ...prefs, level: 'bogus' as 'all' }))).toBe('invalid');
    expect(await api.requestDeletion(P)).toBeUndefined();
  });

  it('createBrief is idempotent and validates like the server', async () => {
    const brief = { service: 'video' as const, budget: 'lt500' as const, deadline: 'asap' as const, locale: 'en' as const };
    const a = await api.createBrief(brief, 'idem-1');
    expect(a.refCode).toMatch(/^VZ-[A-HJ-NP-Z2-9]{6}$/);
    expect(await api.createBrief(brief, 'idem-1')).toEqual(a);
    expect(await outcome(api.createBrief({ ...brief, service: 'nope' as 'video' }, 'idem-2'))).toBe('invalid');
  });

  it('state is per instance (fresh per launch)', async () => {
    await api.taskAction(P, 'tsk_2', { action: 'approve' });
    expect((await createDemoApi('en', NOW).listTasks(P)).find((t) => t.id === 'tsk_2')?.status).toBe('client_review');
  });
});
