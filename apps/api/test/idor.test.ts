/**
 * IDOR / token-scope tests: a project token can only ever touch its own project, whatever id the URL or body names.
 * The route table is checked against the live router, so a new project route cannot ship without a case here.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { SignJWT } from 'jose';
import { JWT_SECRET, fixture, makeApp, routesOf, type H } from './helpers';

let h: H;
afterEach(() => h.app.close());

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
const OK_BODY = { clientMsgId: 'idor-msg-00000001', body: 'hi' };

/** [method, path under /v1/projects/:id, body] — every project-scoped route, with a plausible body. */
const ROUTES: Array<[Method, string, unknown]> = [
  ['GET', '/overview', undefined],
  ['GET', '/tasks', undefined],
  ['POST', '/requests', { title: 'Another request' }],
  ['POST', '/tasks/TASK/actions', { action: 'approve' }],
  ['POST', '/milestones/brief/feedback', { type: 'approve' }],
  ['GET', '/files', undefined],
  ['POST', '/files', { key: 'k', name: 'a.png', size: 1, type: 'image/png' }],
  ['GET', '/messages', undefined],
  ['POST', '/messages', OK_BODY],
  ['POST', '/messages/MSG/reactions', { emoji: '👍' }],
  ['POST', '/messages/MSG/resolve', { resolved: true }],
  ['POST', '/read', {}],
  ['GET', '/activity', undefined],
  ['GET', '/prefs', undefined],
  ['PUT', '/prefs', { level: 'none', digest: false, quietHours: { enabled: false, from: '22:00', to: '08:00' } }],
  ['DELETE', '/me', undefined],
];

async function twoProjects() {
  const a = await fixture(h, 'Project A');
  const b = await fixture(h, 'Project B');
  const bMsg = (await h.call('POST', `/v1/projects/${b.p.id}/messages`, { token: b.token, body: { clientMsgId: 'b-secret-msg-0001', body: 'secret of B' } })).json<{ id: string }>();
  return { a, b, bMsg };
}

const url = (id: string, path: string, f?: { review: { id: string } }, msg = 'msg_x') => `/v1/projects/${id}${path.replace('TASK', f?.review.id ?? 'tsk_x').replace('MSG', msg)}`;

describe('route table is complete', () => {
  it('covers every route the router registers under /v1/projects/:id', async () => {
    h = await makeApp();
    const found = routesOf(h.app).filter((r) => r.includes(' /v1/projects/:id'));
    const norm = (p: string) => p.replace('TASK', ':taskId').replace('MSG', ':mid').replace('/milestones/brief/', '/milestones/:key/');
    const covered = new Set(ROUTES.map(([m, p]) => `${m} /v1/projects/:id${norm(p)}`));
    expect(found).toEqual([...covered].sort());
  });
});

describe('a project token is useless on any other project', () => {
  it.each(ROUTES)('%s %s -> 403 for another project id, and nothing changes', async (method, path, body) => {
    h = await makeApp();
    const { a, b, bMsg } = await twoProjects();
    const r = await h.call(method, url(b.p.id, path, b, bMsg.id), { token: a.token, body, idem: method === 'POST' ? 'idor-key-00000001' : false });
    expect(r.statusCode).toBe(403);
    expect(h.err(r)).toBe('forbidden');
    expect(r.body).not.toContain(b.p.title);

    // B is untouched
    expect((await h.store.getProject(b.p.id))!.deletionRequestedAt).toBeUndefined();
    expect((await h.store.getTask(b.p.id, b.review.id))!.status).toBe('client_review');
    expect(await h.store.listMessages(b.p.id, { threadKey: 'general', limit: 10 })).toHaveLength(1);
    expect((await h.store.getProject(b.p.id))!.prefs).toBeUndefined();
    expect((await h.store.listTasks(b.p.id)).filter((t) => t.isRequest)).toHaveLength(0);
    expect(await h.store.listActivity(b.p.id, { limit: 10 })).toHaveLength(0);
  });

  it('an unknown project id is 403 too (no existence oracle)', async () => {
    h = await makeApp();
    const a = await fixture(h);
    const real = await h.call('GET', `/v1/projects/prj_does_not_exist/overview`, { token: a.token });
    const other = await h.call('GET', `/v1/projects/${(await fixture(h, 'B')).p.id}/overview`, { token: a.token });
    expect([real.statusCode, other.statusCode]).toEqual([403, 403]);
    expect(real.body).toBe(other.body);
  });

  it('own project + another project\'s resource ids -> 404 / 400, never data', async () => {
    h = await makeApp();
    const { a, b, bMsg } = await twoProjects();
    const base = `/v1/projects/${a.p.id}`;
    const call = (method: Method, path: string, body?: unknown) => h.call(method, base + path, { token: a.token, body, idem: false });

    expect((await call('POST', `/tasks/${b.review.id}/actions`, { action: 'approve' })).statusCode).toBe(404);
    expect((await h.store.getTask(b.p.id, b.review.id))!.status).toBe('client_review');
    expect((await call('POST', `/messages/${bMsg.id}/reactions`, { emoji: '👍' })).statusCode).toBe(404);
    expect((await call('POST', `/messages/${bMsg.id}/resolve`, { resolved: true })).statusCode).toBe(404);
    expect((await h.store.getMessage(b.p.id, bMsg.id))!.resolved).toBe(false);

    // threads, pins and attachments that name B's objects
    const post = (body: object) => call('POST', '/messages', { clientMsgId: 'idor-cross-0001' + Math.random().toString(36).slice(2, 8), body: 'x', ...body });
    expect((await post({ threadParent: { kind: 'task', id: b.review.id } })).statusCode).toBe(404);
    expect((await post({ threadParent: { kind: 'message', id: bMsg.id } })).statusCode).toBe(404);

    const up = await h.upload(b.token); // B legitimately uploaded a file under B's prefix
    const file = { key: up.key, name: up.name, size: up.size, type: up.type };
    expect((await call('POST', '/files', file)).statusCode).toBe(400);
    expect((await call('POST', '/milestones/brief/feedback', { type: 'changes', note: 'x', attachments: [file] })).statusCode).toBe(400);
    expect((await post({ attachments: [file] })).statusCode).toBe(400);
    const bFile = (await h.call('POST', `/v1/projects/${b.p.id}/files`, { token: b.token, body: file, idem: false })).json<{ id: string }>();
    expect((await post({ pin: { fileId: bFile.id, n: 1 } })).statusCode).toBe(400);
    expect((await post({ threadParent: { kind: 'file', id: bFile.id } })).statusCode).toBe(404);
    expect((await call('GET', `/messages?threadKind=task&threadId=${b.review.id}`)).json<unknown[]>()).toEqual([]);

    // lists never include B's rows
    for (const path of ['/tasks', '/files', '/messages', '/activity']) {
      const r = await call('GET', path);
      expect(r.body, path).not.toContain(b.p.id);
      expect(r.body, path).not.toContain('secret of B');
    }
  });

  it('presign for purpose project and device registration are bound to the token project', async () => {
    h = await makeApp();
    const { a, b } = await twoProjects();
    const dev = { token: 'fcm-token-abcdef1234567890', projectId: b.p.id, locale: 'en', platform: 'android' };
    expect((await h.call('POST', '/v1/devices', { token: a.token, body: dev, idem: false })).statusCode).toBe(403);
    expect(await h.store.listDevices(b.p.id)).toEqual([]);
    const body = { name: 'a.png', type: 'image/png', size: 10, purpose: 'project' };
    expect((await h.call('POST', '/v1/uploads/presign', { body, idem: false })).statusCode).toBe(401);
    const t = (await h.call('POST', '/v1/uploads/presign', { token: a.token, body, idem: false })).json<{ key: string }>();
    expect(t.key.startsWith(`projects/${a.p.id}/`)).toBe(true); // always the TOKEN's project, there is no way to ask for another
  });
});

describe('tokens', () => {
  const sign = (o: { aud?: string; iss?: string; sub?: string; tv?: number; secret?: string; exp?: string | number; role?: string; alg?: string }) =>
    new SignJWT({ role: o.role ?? 'client', tv: o.tv ?? 0 })
      .setProtectedHeader({ alg: o.alg ?? 'HS256' })
      .setIssuer(o.iss ?? 'vizo-api')
      .setAudience(o.aud ?? 'vizo-client')
      .setSubject(o.sub!)
      .setIssuedAt()
      .setExpirationTime(o.exp ?? '1h')
      .sign(new TextEncoder().encode(o.secret ?? JWT_SECRET));

  it('rejects missing, malformed, foreign, expired and wrong-audience tokens with a uniform 401', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const get = (token?: string, headers: Record<string, string> = {}) => h.call('GET', `/v1/projects/${f.p.id}/overview`, { token, headers, idem: false });
    const bad: Array<[string, Awaited<ReturnType<typeof get>>]> = [
      ['no token', await get()],
      ['garbage', await get('not-a-jwt')],
      ['basic scheme', await get(undefined, { authorization: 'Basic abcdefghij' })],
      ['wrong secret', await get(await sign({ sub: f.p.id, secret: 'another-secret-0123456789-0123456789-xx' }))],
      ['wrong audience (admin)', await get(await sign({ sub: f.p.id, aud: 'vizo-admin' }))],
      ['wrong issuer', await get(await sign({ sub: f.p.id, iss: 'someone-else' }))],
      ['expired', await get(await sign({ sub: f.p.id, exp: Math.floor(Date.now() / 1000) - 60 }))],
      ['wrong role', await get(await sign({ sub: f.p.id, role: 'omar' }))],
      ['alg none', await get(`${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(JSON.stringify({ iss: 'vizo-api', aud: 'vizo-client', sub: f.p.id, role: 'client', tv: 0, exp: 9999999999 })).toString('base64url')}.`)],
      ['HS512 instead of HS256', await get(await sign({ sub: f.p.id, alg: 'HS512' }))],
      ['stale tokenVersion', await get(await sign({ sub: f.p.id, tv: 7 }))],
      ['unknown project', await get(await sign({ sub: 'prj_gone' }))],
    ];
    for (const [name, r] of bad) {
      expect(r.statusCode, name).toBe(401);
      expect(h.err(r), name).toBe('unauthorized');
    }
    expect(new Set(bad.map(([, r]) => r.body)).size).toBe(1); // identical body: nothing to learn from it
    expect((await get(await sign({ sub: f.p.id }))).statusCode).toBe(200); // the same helper with valid claims works
  });

  it('an admin token never opens client routes, and a client token never opens admin routes', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const admin = await h.adminToken();
    expect((await h.call('GET', `/v1/projects/${f.p.id}/overview`, { token: admin })).statusCode).toBe(401);
    expect((await h.call('POST', '/v1/devices', { token: admin, body: { token: 'fcm-token-abcdef1234567890', projectId: f.p.id, locale: 'en', platform: 'android' }, idem: false })).statusCode).toBe(401);
    for (const [method, path] of [['GET', '/v1/admin/projects'], ['GET', '/v1/admin/briefs'], ['GET', `/v1/admin/projects/${f.p.id}`], ['POST', `/v1/admin/projects/${f.p.id}/messages`], ['POST', `/v1/admin/projects/${f.p.id}/notify`], ['PATCH', `/v1/admin/projects/${f.p.id}/milestones/design`]] as const) {
      const r = await h.call(method, path, { token: f.token, body: {}, idem: false });
      expect(r.statusCode, `${method} ${path}`).toBe(401);
    }
  });

  it('revoking (DELETE /me bumps tokenVersion) kills the token on every route', async () => {
    h = await makeApp();
    const f = await fixture(h);
    expect((await h.call('DELETE', `/v1/projects/${f.p.id}/me`, { token: f.token })).statusCode).toBe(204);
    for (const [method, path, body] of ROUTES) {
      const r = await h.call(method, url(f.p.id, path, f), { token: f.token, body, idem: method === 'POST' ? 'idor-key-00000002' : false });
      expect(r.statusCode, `${method} ${path}`).toBe(401);
    }
  });
});
