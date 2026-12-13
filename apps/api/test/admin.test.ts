import { FileItem, Message, PROJECT_CODE_RE, type ProjectKind } from '@vizo/shared';
import { generate } from 'otplib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_PASSWORD, TOTP_SECRET, addTask, fixture, makeApp, routesOf, type H } from './helpers';

let h: H;
// The clock is held mid-way through a 30 s code step, so a code cannot expire between being made and being checked.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Math.floor(Date.now() / 30_000) * 30_000 + 15_000);
});
afterEach(async () => {
  await h.app.close();
  vi.useRealTimers();
});

const totp = (steps = 0) => generate({ secret: TOTP_SECRET, epoch: Math.floor(Date.now() / 1000) + steps * 30 });
let n = 0;
/** each call comes from a fresh IP unless one is given (the login limit is per IP) */
const login = (body: unknown, ip = `10.9.${Math.floor(++n / 250)}.${(n % 250) + 1}`) => h.call('POST', '/v1/admin/login', { body, idem: false, ip });
const ALL_PREFS = { level: 'all', digest: true, quietHours: { enabled: false, from: '22:00', to: '08:00' } } as const;

describe('POST /v1/admin/login', () => {
  it('password + TOTP issue a 12 h admin token that opens the admin API', async () => {
    h = await makeApp();
    const r = await login({ password: ADMIN_PASSWORD, totp: await totp() });
    expect(r.statusCode).toBe(200);
    const { token, expiresAt } = r.json<{ token: string; expiresAt: string }>();
    expect(Date.parse(expiresAt) - Date.now()).toBeGreaterThan(11.9 * 3600_000);
    expect(Date.parse(expiresAt) - Date.now()).toBeLessThanOrEqual(12 * 3600_000);
    expect((await h.call('GET', '/v1/admin/projects', { token, idem: false })).statusCode).toBe(200);
  });

  it('every wrong credential gets the same 401 body (no oracle for which factor failed)', async () => {
    h = await makeApp();
    const good = await totp();
    const cases: Array<[string, unknown]> = [
      ['wrong password', { password: 'not the password', totp: good }],
      ['password with trailing space', { password: ADMIN_PASSWORD + ' ', totp: good }],
      ['wrong code', { password: ADMIN_PASSWORD, totp: await totp(40) }],
      ['non-numeric code', { password: ADMIN_PASSWORD, totp: 'abcdef' }],
      ['short code', { password: ADMIN_PASSWORD, totp: '12345' }],
      ['code with spaces', { password: ADMIN_PASSWORD, totp: ` ${good} ` }],
      ['both wrong', { password: 'x', totp: '000000' }],
      ['two steps old', { password: ADMIN_PASSWORD, totp: await totp(-2) }],
      ['two steps ahead', { password: ADMIN_PASSWORD, totp: await totp(2) }],
    ];
    const bodies = new Set<string>();
    for (const [name, body] of cases) {
      const r = await login(body);
      expect(r.statusCode, name).toBe(401);
      expect(h.err(r), name).toBe('unauthorized');
      bodies.add(r.body);
    }
    expect([...bodies]).toEqual(['{"error":"unauthorized","message":"invalid credentials"}']);
  });

  it('malformed bodies are 400 and never reach the password check', async () => {
    h = await makeApp();
    for (const body of [{}, { password: ADMIN_PASSWORD }, { totp: '123456' }, { password: '', totp: '123456' }, { password: ADMIN_PASSWORD, totp: '' }, { password: 'x'.repeat(257), totp: '123456' }, { password: 123, totp: '123456' }, { password: ADMIN_PASSWORD, totp: ['123456'] }, [], null]) {
      const r = await login(body);
      expect(r.statusCode, JSON.stringify(body)).toBe(400);
    }
  });

  it('accepts the neighbouring 30 s steps (clock drift) but each code only once', async () => {
    h = await makeApp();
    const code = await totp(-1);
    expect((await login({ password: ADMIN_PASSWORD, totp: code })).statusCode).toBe(200);
    expect((await login({ password: ADMIN_PASSWORD, totp: code })).statusCode).toBe(401); // replay
    expect((await login({ password: ADMIN_PASSWORD, totp: await totp(1) })).statusCode).toBe(200);
  });

  it('a wrong password does not burn the code', async () => {
    h = await makeApp();
    const code = await totp();
    expect((await login({ password: 'wrong', totp: code })).statusCode).toBe(401);
    expect((await login({ password: ADMIN_PASSWORD, totp: code })).statusCode).toBe(200);
  });

  it('is rate limited to 5 attempts per 15 minutes per IP, even for correct credentials', async () => {
    h = await makeApp();
    for (let i = 0; i < 5; i++) expect((await login({ password: 'wrong', totp: '000000' }, '10.0.0.1')).statusCode).toBe(401);
    const blocked = await login({ password: ADMIN_PASSWORD, totp: await totp() }, '10.0.0.1');
    expect(blocked.statusCode).toBe(429);
    expect(h.err(blocked)).toBe('rate_limited');
    expect((await login({ password: ADMIN_PASSWORD, totp: await totp() }, '10.0.0.2')).statusCode).toBe(200);
  });

  it('is closed when the hash or the TOTP secret is not configured', async () => {
    h = await makeApp({ ADMIN_PASSWORD_HASH: '' });
    expect((await login({ password: ADMIN_PASSWORD, totp: await totp() })).statusCode).toBe(401);
    await h.app.close();
    h = await makeApp({ ADMIN_TOTP_SECRET: '' });
    expect((await login({ password: ADMIN_PASSWORD, totp: await totp() })).statusCode).toBe(401);
    await h.app.close();
    h = await makeApp({ ADMIN_PASSWORD_HASH: 'scrypt:garbage' }); // unparseable hash never matches
    expect((await login({ password: 'scrypt:garbage', totp: await totp() })).statusCode).toBe(401);
  });
});

describe('admin auth', () => {
  it('every admin route except login needs the admin token', async () => {
    h = await makeApp();
    const routes = routesOf(h.app).filter((r) => r.includes(' /v1/admin/') && !r.endsWith('/login'));
    expect(routes).toHaveLength(18); // adding an admin route means adding its cases here
    const f = await fixture(h);
    const admin = await h.adminToken();
    for (const r of routes) {
      const [method, path] = r.split(' ') as ['GET', string];
      const concrete = path.replace(':id', f.p.id).replace(':taskId', f.review.id).replace(':key', 'design');
      for (const token of [undefined, 'junk', f.token]) {
        const res = await h.call(method, concrete, { token, body: {}, idem: false });
        expect(res.statusCode, `${r} token=${token ? 'x' : 'none'}`).toBe(401);
      }
      expect((await h.call(method, concrete, { token: admin, body: {}, idem: false })).statusCode, r).not.toBe(401);
    }
  });

  it('an expired admin token is rejected', async () => {
    h = await makeApp();
    const { SignJWT } = await import('jose');
    const t = await new SignJWT({ role: 'omar' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('vizo-api')
      .setAudience('vizo-admin')
      .setSubject('omar')
      .setExpirationTime(Math.floor(Date.now() / 1000) - 5)
      .sign(new TextEncoder().encode('test-secret-0123456789-0123456789-abcdef'));
    expect((await h.call('GET', '/v1/admin/projects', { token: t, idem: false })).statusCode).toBe(401);
  });
});

describe('briefs', () => {
  const brief = (n: number) => ({ service: 'website', budget: 'unsure', deadline: 'flexible', name: `Client ${n}`, locale: 'en' });

  it('lists newest first, filters, pages, and patches status + private note', async () => {
    h = await makeApp();
    const admin = await h.adminToken();
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await h.call('POST', '/v1/briefs', { body: brief(i), ip: `10.1.0.${i}` });
      expect(r.statusCode).toBe(201);
    }
    const list = (q = '') => h.call('GET', `/v1/admin/briefs${q}`, { token: admin, idem: false }).then((r) => r.json<Array<{ id: string; name: string; status: string; createdAt: string; note?: string }>>());
    const all = await list();
    expect(all.map((b) => b.name)).toEqual(['Client 3', 'Client 2', 'Client 1', 'Client 0']);
    ids.push(...all.map((b) => b.id));
    expect(await list('?limit=2')).toHaveLength(2);
    expect((await list(`?before=${encodeURIComponent(all[1]!.createdAt)}`)).map((b) => b.name)).toEqual(['Client 1', 'Client 0']);

    const r = await h.call('PATCH', `/v1/admin/briefs/${ids[0]}`, { token: admin, body: { status: 'contacted', note: 'Called on Sunday' }, idem: false });
    expect(r.json()).toMatchObject({ status: 'contacted', note: 'Called on Sunday' });
    expect((await list('?status=contacted')).map((b) => b.id)).toEqual([ids[0]]);
    expect((await list('?status=new')).length).toBe(3);
    const cleared = await h.call('PATCH', `/v1/admin/briefs/${ids[0]}`, { token: admin, body: { note: null }, idem: false });
    expect(cleared.json()).not.toHaveProperty('note');
    expect(cleared.json()).toMatchObject({ status: 'contacted' });

    for (const q of ['?limit=0', '?limit=101', '?status=nope', '?before=yesterday']) expect((await h.call('GET', `/v1/admin/briefs${q}`, { token: admin, idem: false })).statusCode, q).toBe(400);
    for (const body of [{ status: 'nope' }, { note: 'x'.repeat(2001) }, { status: 5 }]) expect((await h.call('PATCH', `/v1/admin/briefs/${ids[1]}`, { token: admin, body, idem: false })).statusCode).toBe(400);
    expect((await h.call('PATCH', '/v1/admin/briefs/brf_nope', { token: admin, body: { status: 'won' }, idem: false })).statusCode).toBe(404);
    expect((await h.call('PATCH', '/v1/admin/briefs/bad..id', { token: admin, body: { status: 'won' }, idem: false })).statusCode).toBe(400);
  });
});

describe('projects', () => {
  it.each([
    ['website', 10, 1],
    ['video', 9, 1],
    ['presentation', 8, 1],
  ] as Array<[ProjectKind, number, number]>)('creates a %s project with a starter template (%i tasks, %i internal)', async (kind, total, internal) => {
    h = await makeApp();
    const admin = await h.adminToken();
    const r = await h.call('POST', '/v1/admin/projects', { token: admin, body: { title: 'Al Fanar site', clientName: 'Fatima', kind }, idem: false });
    expect(r.statusCode).toBe(201);
    const p = r.json<{ id: string; code: string; kind: string; status: string; milestones: Array<{ status: string }> }>();
    expect(p.code).toMatch(PROJECT_CODE_RE);
    expect(p).toMatchObject({ kind, status: 'active' });
    expect(p.milestones.map((m) => m.status)).toEqual(['current', 'upcoming', 'upcoming', 'upcoming', 'upcoming', 'upcoming']);
    const tasks = await h.store.listTasks(p.id);
    expect(tasks).toHaveLength(total);
    expect(tasks.filter((t) => !t.visibleToClient)).toHaveLength(internal);
    expect(tasks.map((t) => t.key)).toEqual(Array.from({ length: total }, (_, i) => `VZ-${i + 1}`));
    expect(new Set(tasks.map((t) => t.order)).size).toBe(total);
    // and the client can use the code straight away
    const link = await h.call('POST', '/v1/projects/link', { body: { code: p.code }, idem: false });
    expect(link.statusCode).toBe(200);
  });

  it('draws unique codes, writes Arabic starter tasks for locale ar, and marks the source brief won', async () => {
    h = await makeApp();
    const admin = await h.adminToken();
    const codes = new Set<string>();
    for (let i = 0; i < 25; i++) codes.add((await h.call('POST', '/v1/admin/projects', { token: admin, body: { title: `P${i}`, clientName: 'X', kind: 'video' }, idem: false })).json<{ code: string }>().code);
    expect(codes.size).toBe(25);

    await h.call('POST', '/v1/briefs', { body: { service: 'video', budget: 'unsure', deadline: 'flexible', locale: 'ar' }, idem: 'brief-key-0001' });
    const [b] = await h.store.listBriefs({ limit: 1 });
    const r = await h.call('POST', '/v1/admin/projects', { token: admin, body: { title: 'فيديو', clientName: 'فاطمة', kind: 'video', locale: 'ar', briefId: b!.id }, idem: false });
    const p = r.json<{ id: string }>();
    expect((await h.store.listTasks(p.id))[0]!.title).toMatch(/[؀-ۿ]/);
    expect((await h.store.getBrief(b!.id))!.status).toBe('won');
  });

  it('validates the body', async () => {
    h = await makeApp();
    const admin = await h.adminToken();
    const ok = { title: 'T', clientName: 'C', kind: 'website' };
    for (const bad of [{}, { ...ok, kind: 'app' }, { ...ok, title: '  ' }, { ...ok, title: 'x'.repeat(121) }, { ...ok, clientName: '' }, { ...ok, clientName: 'x'.repeat(81) }, { ...ok, locale: 'fr' }, { ...ok, briefId: 'a b' }]) {
      expect((await h.call('POST', '/v1/admin/projects', { token: admin, body: bad, idem: false })).statusCode, JSON.stringify(bad)).toBe(400);
    }
    expect(await h.store.listProjects()).toEqual([]);
  });

  it('lists projects and returns the full admin view (internal tasks flagged, files signed)', async () => {
    h = await makeApp();
    const admin = await h.adminToken();
    const f = await fixture(h, 'First');
    await fixture(h, 'Second');
    const list = (await h.call('GET', '/v1/admin/projects', { token: admin, idem: false })).json<Array<{ title: string; unread: object }>>();
    expect(list.map((p) => p.title).sort()).toEqual(['First', 'Second']);
    const one = (await h.call('GET', `/v1/admin/projects/${f.p.id}`, { token: admin, idem: false })).json<{ tasks: Array<{ id: string; visibleToClient: boolean }>; files: unknown[] }>();
    expect(one.tasks.find((t) => t.id === f.internal.id)!.visibleToClient).toBe(false);
    expect(one.tasks.find((t) => t.id === f.review.id)!.visibleToClient).toBe(true);
    expect((await h.call('GET', '/v1/admin/projects/prj_nope', { token: admin, idem: false })).statusCode).toBe(404);
    expect((await h.call('GET', '/v1/admin/projects/bad..id', { token: admin, idem: false })).statusCode).toBe(400);
  });

  it('patches title, client name and status', async () => {
    h = await makeApp();
    const admin = await h.adminToken();
    const { p, token } = await h.project();
    const r = await h.call('PATCH', `/v1/admin/projects/${p.id}`, { token: admin, body: { title: 'Renamed', status: 'paused' }, idem: false });
    expect(r.json()).toMatchObject({ title: 'Renamed', status: 'paused' });
    expect((await h.call('GET', `/v1/projects/${p.id}/overview`, { token })).json<{ project: { title: string } }>().project.title).toBe('Renamed');
    for (const bad of [{ status: 'gone' }, { title: '' }, { title: 'x'.repeat(121) }]) expect((await h.call('PATCH', `/v1/admin/projects/${p.id}`, { token: admin, body: bad, idem: false })).statusCode).toBe(400);
  });

  it('moves milestones: one current, due dates set and cleared, last done = delivered', async () => {
    h = await makeApp();
    const admin = await h.adminToken();
    const { p } = await h.project();
    const patch = (key: string, body: unknown) => h.call('PATCH', `/v1/admin/projects/${p.id}/milestones/${key}`, { token: admin, body, idem: false });
    const states = async () => (await h.store.getProject(p.id))!.milestones.map((m) => m.status[0]).join('');
    expect(await states()).toBe('cuuuuu');
    expect((await patch('brief', { status: 'done' })).statusCode).toBe(200);
    expect((await patch('design', { status: 'current' })).json()).toMatchObject({ key: 'design', status: 'current' });
    expect(await states()).toBe('ducuuu'); // brief done, design current
    const due = '2026-12-31T00:00:00.000Z';
    expect((await patch('design', { dueDate: due })).json()).toMatchObject({ dueDate: due });
    expect((await patch('design', { dueDate: null })).json()).not.toHaveProperty('dueDate');
    await patch('discovery', { status: 'current' });
    expect(await states()).toBe('dcuuuu'); // only one current at any time
    for (const key of ['brief', 'discovery', 'design', 'build', 'review', 'delivered']) await patch(key, { status: 'done' });
    expect((await h.store.getProject(p.id))!.status).toBe('delivered');
    await patch('delivered', { status: 'current' });
    const after = (await h.store.getProject(p.id))!;
    expect(after.status).toBe('active');
    expect(after.milestones[5]).not.toHaveProperty('approvedAt');
    for (const [key, body] of [['launch', { status: 'done' }], ['design', { status: 'late' }], ['design', { dueDate: 'tomorrow' }]] as const) expect((await patch(key, body)).statusCode).toBe(400);
  });
});

describe('tasks', () => {
  const setup = async () => {
    h = await makeApp();
    const f = await fixture(h);
    await h.device(f.p.id);
    await h.store.updateProject(f.p.id, { prefs: ALL_PREFS });
    return { ...f, admin: await h.adminToken() };
  };
  const T = (f: { p: { id: string } }, rest = '') => `/v1/admin/projects/${f.p.id}/tasks${rest}`;

  it('creates tasks (defaults, internal, client-assigned push) and validates input', async () => {
    const f = await setup();
    const r = await h.call('POST', T(f), { token: f.admin, body: { title: 'Collect brand colours', assignee: 'client', dueDate: '2026-12-20T00:00:00.000Z', labels: ['content'], checklist: [{ text: 'Primary colour' }, { text: 'Logo', assignee: 'client', done: true }] }, idem: false });
    expect(r.statusCode).toBe(201);
    const t = r.json<{ id: string; key: string; status: string; priority: string; order: number; checklist: Array<{ id: string; assignee: string }>; visibleToClient: boolean }>();
    expect(t).toMatchObject({ status: 'todo', priority: 'medium', visibleToClient: true });
    expect(t.checklist.map((c) => c.assignee)).toEqual(['omar', 'client']);
    expect(new Set(t.checklist.map((c) => c.id)).size).toBe(2);
    expect(t.key).toMatch(/^VZ-\d+$/);
    expect(t.order).toBeGreaterThan((await h.store.listTasks(f.p.id)).filter((x) => x.id !== t.id).reduce((m, x) => Math.max(m, x.order), 0));
    expect(h.pushes).toHaveLength(1);
    expect(h.pushes[0]).toMatchObject({ title: 'New task for you', data: { kind: 'task_assigned', projectId: f.p.id, link: `/project/${f.p.id}/task/${t.id}` } });
    expect(h.events.filter((e) => e.event === 'task:update')).toHaveLength(1);

    const hidden = await h.call('POST', T(f), { token: f.admin, body: { title: 'Chase invoice', assignee: 'client', visibleToClient: false }, idem: false });
    expect(hidden.statusCode).toBe(201);
    expect(h.events.filter((e) => e.event === 'task:update')).toHaveLength(1); // internal: not broadcast
    expect(h.pushes).toHaveLength(1); // nor pushed
    const seen = (await h.call('GET', `/v1/projects/${f.p.id}/tasks`, { token: f.token })).json<Array<{ title: string }>>();
    expect(seen.map((x) => x.title)).not.toContain('Chase invoice');

    for (const bad of [{}, { title: '' }, { title: 'x'.repeat(121) }, { title: 'a', priority: 'now' }, { title: 'a', labels: ['x'] }, { title: 'a', status: 'blocked' }, { title: 'a', assignee: 'admin' }, { title: 'a', description: 'x'.repeat(2001) }, { title: 'a', checklist: Array(31).fill({ text: 'x' }) }, { title: 'a', milestoneKey: 'launch' }, { title: 'a', dueDate: 'soon' }]) {
      expect((await h.call('POST', T(f), { token: f.admin, body: bad, idem: false })).statusCode, JSON.stringify(bad).slice(0, 60)).toBe(400);
    }
    expect((await h.call('POST', '/v1/admin/projects/prj_nope/tasks', { token: f.admin, body: { title: 'x' }, idem: false })).statusCode).toBe(404);
  });

  it('patches fields, clears with null, and cannot touch another project\'s task', async () => {
    const f = await setup();
    const other = await fixture(h, 'Other');
    const r = await h.call('PATCH', T(f, `/${f.review.id}`), { token: f.admin, body: { title: 'New title', priority: 'urgent', description: 'Details', dueDate: '2026-12-24T00:00:00.000Z', blockedReason: 'Waiting for logo' }, idem: false });
    expect(r.json()).toMatchObject({ title: 'New title', priority: 'urgent', description: 'Details', blockedReason: 'Waiting for logo', visibleToClient: true });
    const cleared = await h.call('PATCH', T(f, `/${f.review.id}`), { token: f.admin, body: { description: null, dueDate: null, blockedReason: null }, idem: false });
    for (const k of ['description', 'dueDate', 'blockedReason']) expect(cleared.json()).not.toHaveProperty(k);
    expect(cleared.json()).toMatchObject({ title: 'New title' });
    const withList = await h.call('PATCH', T(f, `/${f.review.id}`), { token: f.admin, body: { checklist: [{ text: 'One' }, { id: 'keep_me', text: 'Two', done: true }] }, idem: false });
    expect(withList.json<{ checklist: Array<{ id: string }> }>().checklist[1]!.id).toBe('keep_me');

    for (const bad of [{ title: '' }, { priority: 'x' }, { requestState: 'maybe' }, { visibleToClient: 'no' }]) expect((await h.call('PATCH', T(f, `/${f.review.id}`), { token: f.admin, body: bad, idem: false })).statusCode).toBe(400);
    expect((await h.call('PATCH', T(f, `/${other.review.id}`), { token: f.admin, body: { title: 'hijack' }, idem: false })).statusCode).toBe(404); // not in this project
    expect((await h.store.getTask(other.p.id, other.review.id))!.title).toBe('Homepage design');
  });

  it('triaging a request needs a reason to decline, logs activity and pushes the client', async () => {
    const f = await setup();
    const req = await addTask(h, f.p, { isRequest: true, requestState: 'pending', title: 'Add a blog', lastActor: 'client' });
    const patch = (body: object) => h.call('PATCH', T(f, `/${req.id}`), { token: f.admin, body, idem: false });
    expect((await patch({ requestState: 'declined' })).statusCode).toBe(400);
    expect((await patch({ requestState: 'declined', declineReason: '   ' })).statusCode).toBe(400);
    const ok = await patch({ requestState: 'declined', declineReason: 'Out of scope for this package' });
    expect(ok.json()).toMatchObject({ requestState: 'declined', declineReason: 'Out of scope for this package' });
    const [a] = await h.store.listActivity(f.p.id, { type: 'request_triaged', limit: 5 });
    expect(a).toMatchObject({ actor: 'omar', refId: req.id, meta: { taskKey: req.key, state: 'declined', reason: 'Out of scope for this package' } });
    expect(h.pushes.at(-1)).toMatchObject({ data: { kind: 'request' } });
    expect(h.pushes.at(-1)!.body).toContain(req.key);
  });

  it('move: logs activity, notifies on client_review, emits task:update + activity:new', async () => {
    const f = await setup();
    const move = (id: string, body: object) => h.call('POST', T(f, `/${id}/move`), { token: f.admin, body, idem: false });
    const r = await move(f.check.id, { status: 'client_review', order: 5 });
    expect(r.json()).toMatchObject({ status: 'client_review', order: 5 });
    const [m] = await h.store.listActivity(f.p.id, { type: 'task_moved', limit: 5 });
    expect(m).toMatchObject({ actor: 'omar', meta: { taskKey: f.check.key, from: 'todo', to: 'client_review' } });
    expect(h.pushes.at(-1)).toMatchObject({ title: 'Ready for your review', data: { kind: 'task_review', link: `/project/${f.p.id}/task/${f.check.id}` } });
    expect(h.events.map((e) => e.event)).toEqual(expect.arrayContaining(['task:update', 'activity:new']));

    const before = h.pushes.length;
    await move(f.review.id, { status: 'done' });
    expect(await h.store.listActivity(f.p.id, { type: 'task_completed', limit: 5 })).toHaveLength(1);
    expect(h.pushes.length).toBe(before); // 'mentions'-grade? level is 'all' here, but the bundle window (60 s) holds the 2nd push
    expect((await h.store.duePushes('9999', 10)).map((j) => j.kind)).toEqual(['task_update']);

    const acts = (await h.store.listActivity(f.p.id, { limit: 20 })).length;
    await move(f.internal.id, { status: 'done' }); // internal: silent
    expect((await h.store.listActivity(f.p.id, { limit: 20 })).length).toBe(acts);
    await move(f.review.id, { status: 'done' }); // same status again: no duplicate activity
    expect(await h.store.listActivity(f.p.id, { type: 'task_completed', limit: 5 })).toHaveLength(1);

    for (const bad of [{}, { status: 'blocked' }, { status: 'done', order: 'first' }, { status: 'done', order: null }]) expect((await move(f.review.id, bad)).statusCode).toBe(400);
    expect((await move('tsk_nope', { status: 'done' })).statusCode).toBe(404);
  });

  it('reorders and deletes', async () => {
    const f = await setup();
    const ids = [f.check.id, f.review.id, f.internal.id];
    expect((await h.call('POST', T(f, '/reorder'), { token: f.admin, body: { ids }, idem: false })).statusCode).toBe(204);
    expect((await h.store.listTasks(f.p.id)).map((t) => t.id)).toEqual(ids);
    expect(h.events.some((e) => e.event === 'task:update')).toBe(true);
    for (const bad of [{ ids: [] }, { ids: ['tsk_nope'] }, { ids: [f.check.id, f.check.id] }, { ids: 'x' }, {}]) expect((await h.call('POST', T(f, '/reorder'), { token: f.admin, body: bad, idem: false })).statusCode).toBe(400);
    const other = await fixture(h, 'Other');
    expect((await h.call('POST', T(f, '/reorder'), { token: f.admin, body: { ids: [other.review.id] }, idem: false })).statusCode).toBe(400);

    expect((await h.call('DELETE', T(f, `/${f.check.id}`), { token: f.admin, idem: false })).statusCode).toBe(204);
    expect((await h.call('DELETE', T(f, `/${f.check.id}`), { token: f.admin, idem: false })).statusCode).toBe(404);
    expect((await h.call('DELETE', T(f, `/${other.review.id}`), { token: f.admin, idem: false })).statusCode).toBe(404);
    expect(await h.store.getTask(other.p.id, other.review.id)).not.toBeNull();
  });
});

describe('messages as Omar, files, notify', () => {
  const setup = async () => {
    h = await makeApp();
    const f = await fixture(h);
    await h.device(f.p.id);
    await h.store.updateProject(f.p.id, { prefs: ALL_PREFS });
    return { ...f, admin: await h.adminToken() };
  };

  it('posts as Omar, idempotently, with a short push that carries a deep link', async () => {
    const f = await setup();
    const long = 'x'.repeat(300);
    const body = { clientMsgId: 'omar-msg-0001', body: long, pinned: true };
    const a = await h.call('POST', `/v1/admin/projects/${f.p.id}/messages`, { token: f.admin, body, idem: false });
    const b = await h.call('POST', `/v1/admin/projects/${f.p.id}/messages`, { token: f.admin, body, idem: false });
    expect([a.statusCode, b.statusCode]).toEqual([201, 201]);
    const m = Message.parse(a.json());
    expect(m).toMatchObject({ author: 'omar', authorName: 'Omar', pinned: true });
    expect(b.json<{ id: string }>().id).toBe(m.id);
    expect(h.pushes).toHaveLength(1); // the replay did not push again
    expect(h.pushes[0]!.body.length).toBeLessThanOrEqual(120);
    expect(h.pushes[0]!.data).toMatchObject({ link: `/project/${f.p.id}/chat`, kind: 'message' });
    const seen = (await h.call('GET', `/v1/projects/${f.p.id}/messages`, { token: f.token })).json<Array<{ id: string }>>();
    expect(seen.map((x) => x.id)).toEqual([m.id]);
    expect((await h.call('GET', `/v1/admin/projects/${f.p.id}/messages`, { token: f.admin, idem: false })).json<unknown[]>()).toHaveLength(1);
    for (const bad of [{ clientMsgId: 'x', body: 'hi' }, { clientMsgId: 'omar-msg-0002', body: '' }, { clientMsgId: 'omar-msg-0002', body: 'hi', pinned: 'yes' }, { clientMsgId: 'omar-msg-0002', body: 'hi', threadParent: { kind: 'task', id: 'tsk_nope' } }]) {
      expect((await h.call('POST', `/v1/admin/projects/${f.p.id}/messages`, { token: f.admin, body: bad, idem: false })).statusCode, JSON.stringify(bad)).toBeGreaterThanOrEqual(400);
    }
  });

  it('at the default "mentions" level only @client messages and replies in a client thread push', async () => {
    h = await makeApp();
    const f = await fixture(h);
    await h.device(f.p.id);
    await h.store.updateProject(f.p.id, { prefs: { ...ALL_PREFS, level: 'mentions' } });
    const admin = await h.adminToken();
    const say = (body: object) => h.call('POST', `/v1/admin/projects/${f.p.id}/messages`, { token: admin, body: { clientMsgId: 'omar-' + Math.random().toString(36).slice(2, 12), ...body }, idem: false });
    await say({ body: 'plain update' });
    expect(h.pushes).toHaveLength(0);
    await say({ body: 'hey @client please check' });
    expect(h.pushes).toHaveLength(1);
  });

  it('presigns under the project prefix, registers deliverables, and the client sees them', async () => {
    const f = await setup();
    const body = { name: 'Final logo (v2).png', type: 'image/png', size: 4096, purpose: 'project' };
    const t = await h.call('POST', `/v1/admin/projects/${f.p.id}/uploads/presign`, { token: f.admin, body, idem: false });
    expect(t.statusCode).toBe(200);
    const { key } = t.json<{ key: string }>();
    expect(key).toMatch(new RegExp(`^projects/${f.p.id}/[0-9a-f-]{36}/Final_logo_v2_.png$`));
    expect((await h.call('POST', `/v1/admin/projects/${f.p.id}/uploads/presign`, { token: f.admin, body: { ...body, type: 'text/html' }, idem: false })).statusCode).toBe(400);
    expect((await h.call('POST', `/v1/admin/projects/${f.p.id}/uploads/presign`, { token: f.admin, body: { ...body, size: 11 * 1024 * 1024 }, idem: false })).statusCode).toBe(400);

    const file = { key, name: 'Final logo (v2).png', size: 4096, type: 'image/png', milestoneKey: 'design' };
    expect((await h.call('POST', `/v1/admin/projects/${f.p.id}/files`, { token: f.admin, body: file, idem: false })).statusCode).toBe(400); // not uploaded yet
    h.storage.put(key, 4096, 'image/png');
    expect((await h.call('POST', `/v1/admin/projects/${f.p.id}/files`, { token: f.admin, body: { ...file, size: 4097 }, idem: false })).statusCode).toBe(400);
    const r = await h.call('POST', `/v1/admin/projects/${f.p.id}/files`, { token: f.admin, body: file, idem: false });
    expect(r.statusCode).toBe(201);
    expect(FileItem.parse(r.json())).toMatchObject({ uploadedBy: 'omar', kind: 'deliverable', milestoneKey: 'design', version: 1 });
    expect((await h.call('POST', `/v1/admin/projects/${f.p.id}/files`, { token: f.admin, body: file, idem: false })).json<{ id: string }>().id).toBe(r.json<{ id: string }>().id);
    expect(h.pushes.at(-1)).toMatchObject({ data: { kind: 'file', link: expect.stringMatching(new RegExp(`^/project/${f.p.id}/file/fil_`)) } });
    expect(await h.store.listActivity(f.p.id, { type: 'file_uploaded', limit: 5 })).toMatchObject([{ actor: 'omar' }]);
    const list = (await h.call('GET', `/v1/projects/${f.p.id}/files`, { token: f.token })).json<unknown[]>();
    expect(list).toHaveLength(1);

    const other = await fixture(h, 'Other');
    const foreign = await h.upload(other.token);
    expect((await h.call('POST', `/v1/admin/projects/${f.p.id}/files`, { token: f.admin, body: { key: foreign.key, name: foreign.name, size: foreign.size, type: foreign.type }, idem: false })).statusCode).toBe(400);
  });

  it('notify sends a short manual push, or reports why not', async () => {
    const f = await setup();
    const r = await h.call('POST', `/v1/admin/projects/${f.p.id}/notify`, { token: f.admin, body: { text: 'Your draft is ready', link: 'files' }, idem: false });
    expect(r.json()).toEqual({ sent: 1, queued: 0 });
    expect(h.pushes[0]).toMatchObject({ body: 'Your draft is ready', data: { kind: 'manual', link: `/project/${f.p.id}/files`, projectId: f.p.id } });
    for (const bad of [{}, { text: '' }, { text: 'x'.repeat(121) }, { text: 'hi', link: 'admin' }, { text: 'hi', link: '../x' }]) expect((await h.call('POST', `/v1/admin/projects/${f.p.id}/notify`, { token: f.admin, body: bad, idem: false })).statusCode).toBe(400);
    const lone = await h.project();
    expect((await h.call('POST', `/v1/admin/projects/${lone.p.id}/notify`, { token: f.admin, body: { text: 'hello' }, idem: false })).json()).toMatchObject({ skipped: 'no_devices' });
    expect((await h.call('POST', '/v1/admin/projects/prj_nope/notify', { token: f.admin, body: { text: 'hello' }, idem: false })).statusCode).toBe(404);
  });
});
