import { ErrorBody } from '@vizo/shared';
import { Writable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { createAuth, hashPassword, verifyPassword } from '../src/auth';
import { loadBaseEnv, loadEnv, trustProxy } from '../src/config';
import { MemoryStore } from '../src/memory';
import { MemoryStorage } from '../src/storage';
import { JWT_SECRET, fixture, makeApp, type H } from './helpers';

let h: H;
afterEach(async () => {
  await h?.app.close(); // the config / password tests never build an app
  h = undefined as unknown as H;
});

describe('config', () => {
  it('refuses a JWT_SECRET under 32 characters (or none) at boot, without echoing it', () => {
    const short = 'a'.repeat(31);
    expect(() => loadEnv({ JWT_SECRET: short })).toThrow(/JWT_SECRET/);
    try {
      loadEnv({ JWT_SECRET: short });
    } catch (e) {
      expect((e as Error).message).not.toContain(short);
    }
    expect(() => loadEnv({})).toThrow(/JWT_SECRET/);
    expect(() => loadEnv({ JWT_SECRET: 'a'.repeat(32) })).not.toThrow();
    expect(() => createAuth('a'.repeat(31))).toThrow(/32/);
  });

  it('validates the rest of the environment without echoing values', () => {
    for (const bad of [{ PORT: 'not-a-port' }, { ADMIN_ORIGIN: 'not a url' }, { NODE_ENV: 'staging' }, { RATE_LIMIT_MAX: '-7' }]) {
      let msg = '';
      try {
        loadEnv({ JWT_SECRET: 'a'.repeat(32), ...bad });
      } catch (e) {
        msg = (e as Error).message;
      }
      expect(msg, JSON.stringify(bad)).toMatch(/^Invalid environment/);
      for (const v of Object.values(bad)) expect(msg).not.toContain(v);
    }
    expect(loadBaseEnv({}).PORT).toBe(3000); // the CLI / worker need no JWT secret
    expect(loadEnv({ JWT_SECRET: 'a'.repeat(32), RESEND_API_KEY: '' }).RESEND_API_KEY).toBeUndefined(); // "FOO=" in a .env means unset
  });

  it('TRUST_PROXY: false | true | hop count | list of proxies', () => {
    expect(trustProxy('false')).toBe(false);
    expect(trustProxy('true')).toBe(true);
    const hop = trustProxy('1') as (a: string, n: number) => boolean;
    expect([hop('x', 0), hop('x', 1)]).toEqual([true, false]);
    expect(trustProxy('10.0.0.1, 172.18.0.0/16')).toEqual(['10.0.0.1', '172.18.0.0/16']);
  });
});

describe('passwords', () => {
  it('scrypt hashes are salted, verify correctly and fail closed on junk', async () => {
    const a = await hashPassword('correct horse battery staple');
    const b = await hashPassword('correct horse battery staple');
    expect(a).not.toBe(b);
    expect(a.startsWith('scrypt:')).toBe(true);
    expect(a).not.toContain('$'); // safe to paste into .env / compose files
    expect(await verifyPassword('correct horse battery staple', a)).toBe(true);
    expect(await verifyPassword('Correct horse battery staple', a)).toBe(false);
    for (const junk of [undefined, '', 'scrypt', 'scrypt:1:2:3:4:5', 'bcrypt:x:y:z:s:h', a.replace(/.$/, 'A'), a.split(':').slice(0, 5).join(':')]) expect(await verifyPassword('anything', junk)).toBe(false);
  });
});

describe('HTTP hardening', () => {
  it('sends security headers and no X-Powered-By', async () => {
    h = await makeApp();
    const r = await h.call('GET', '/health');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['content-security-policy']).toContain("default-src 'none'");
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(r.headers['strict-transport-security']).toBeDefined();
    expect(r.headers['x-frame-options']).toBeDefined();
  });

  it('CORS: closed by default; only ADMIN_ORIGIN when set', async () => {
    h = await makeApp();
    const evil = { origin: 'https://evil.example', 'access-control-request-method': 'POST' };
    const closed = await h.call('GET', '/health', { headers: { origin: 'https://evil.example' } });
    expect(closed.headers['access-control-allow-origin']).toBeUndefined();
    expect((await h.app.inject({ method: 'OPTIONS', url: '/v1/briefs', headers: evil })).headers['access-control-allow-origin']).toBeUndefined();
    await h.app.close();

    h = await makeApp({ ADMIN_ORIGIN: 'https://admin.vizo.qa' });
    const ok = await h.app.inject({ method: 'OPTIONS', url: '/v1/admin/projects', headers: { origin: 'https://admin.vizo.qa', 'access-control-request-method': 'GET' } });
    expect(ok.headers['access-control-allow-origin']).toBe('https://admin.vizo.qa');
    expect(ok.headers['access-control-allow-origin']).not.toBe('*');
    expect((await h.app.inject({ method: 'OPTIONS', url: '/v1/admin/projects', headers: evil })).headers['access-control-allow-origin']).toBeUndefined();
    expect((await h.call('GET', '/health', { headers: { origin: 'https://evil.example' } })).headers['access-control-allow-origin']).toBeUndefined();
  });

  it('caps JSON bodies at 100 KB with the shared error shape', async () => {
    h = await makeApp();
    const big = JSON.stringify({ service: 'website', budget: 'unsure', deadline: 'asap', locale: 'en', details: 'x'.repeat(101 * 1024) });
    const r = await h.call('POST', '/v1/briefs', { headers: { 'content-type': 'application/json' }, body: big as unknown as object });
    expect(r.statusCode).toBe(413);
    expect(ErrorBody.parse(r.json()).error).toBe('too_large');
    const under = JSON.stringify({ service: 'website', budget: 'unsure', deadline: 'asap', locale: 'en', details: 'x'.repeat(90 * 1024) });
    const r2 = await h.call('POST', '/v1/briefs', { headers: { 'content-type': 'application/json' }, body: under as unknown as object });
    expect(r2.statusCode).toBe(400); // parsed fine, rejected by validation (details > 2000)
  });

  it('rejects prototype-pollution payloads and leaves Object.prototype alone', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const post = (path: string, raw: string, token?: string) => h.call('POST', path, { token, headers: { 'content-type': 'application/json' }, body: raw as unknown as object });
    for (const raw of ['{"__proto__":{"polluted":"yes"}}', '{"constructor":{"prototype":{"polluted":"yes"}}}', '{"title":"abcd","__proto__":{"isAdmin":true}}']) {
      const r = await post(`/v1/projects/${f.p.id}/requests`, raw, f.token);
      expect(r.statusCode, raw).toBe(400);
      expect(h.err(r)).toBe('invalid');
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
    // a nested __proto__ in a record-typed field (meta / headers) can't reach prototypes either
    const login = await post('/v1/admin/login', '{"password":"x","totp":"123456","__proto__":{"a":1}}');
    expect(login.statusCode).toBe(400);
  });

  it('malformed JSON, wrong content type and empty bodies all give a generic 4xx in the shared shape', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const path = `/v1/projects/${f.p.id}/requests`;
    const cases: Array<[string, Record<string, string>, string | undefined, number]> = [
      ['broken json', { 'content-type': 'application/json' }, '{"title": "abc', 400],
      ['empty body', { 'content-type': 'application/json' }, '', 400],
      ['text/plain', { 'content-type': 'text/plain' }, 'title=abc', 400], // fastify's built-in text parser; validation rejects the string
      ['form', { 'content-type': 'application/x-www-form-urlencoded' }, 'title=abc', 415],
    ];
    for (const [name, headers, body, status] of cases) {
      const r = await h.call('POST', path, { token: f.token, headers, body: body as unknown as object });
      expect(r.statusCode, name).toBe(status);
      const e = ErrorBody.parse(r.json());
      expect(e.error, name).toBe('invalid');
      expect(r.body, name).not.toMatch(/Unexpected|JSON|token|position|stack/i);
    }
  });

  it('unknown routes and wrong methods are the shared 404; ids in the path are validated, not trusted', async () => {
    h = await makeApp();
    const f = await fixture(h);
    for (const [m, u] of [['GET', '/nope'], ['PUT', '/health'], ['GET', '/v1'], ['GET', '/v1/admin'], ['DELETE', '/v1/briefs']] as const) {
      const r = await h.call(m, u, { idem: false });
      expect(r.statusCode, `${m} ${u}`).toBe(404);
      expect(r.json()).toEqual({ error: 'not_found' });
    }
    for (const bad of ['..%2F..%2Fetc', '%00', 'a'.repeat(65), 'a b', '%3Cscript%3E']) {
      const r = await h.call('POST', `/v1/projects/${f.p.id}/tasks/${bad}/actions`, { token: f.token, body: { action: 'approve' }, idem: false });
      expect([400, 404], bad).toContain(r.statusCode);
      expect(r.body).not.toContain('etc');
    }
  });

  it('unexpected errors give a bare 500 { error: "server" }: no message, no stack, no connection strings', async () => {
    h = await makeApp();
    const f = await fixture(h);
    h.store.listTasks = async () => {
      throw new Error('connect ECONNREFUSED mongodb://admin:hunter2@db:27017/vizo');
    };
    const r = await h.call('GET', `/v1/projects/${f.p.id}/tasks`, { token: f.token });
    expect(r.statusCode).toBe(500);
    expect(r.json()).toEqual({ error: 'server' });
    expect(r.body).not.toMatch(/hunter2|mongodb|ECONNREFUSED|\bat \w/);
    expect(ErrorBody.parse(r.json()).error).toBe('server');
  });

  it('every error response parses as the shared ErrorBody', async () => {
    h = await makeApp();
    const f = await fixture(h);
    const rs = [
      await h.call('GET', '/nope', { idem: false }),
      await h.call('POST', '/v1/briefs', { body: {}, idem: false }),
      await h.call('GET', `/v1/projects/${f.p.id}/tasks`, { idem: false }),
      await h.call('GET', `/v1/projects/prj_other/tasks`, { token: f.token }),
      await h.call('POST', '/v1/projects/link', { body: { code: 'ZZZZZZ' }, idem: false }),
      await h.call('POST', `/v1/projects/${f.p.id}/tasks/${f.review.id}/actions`, { token: f.token, body: { action: 'toggle_check' }, idem: false }),
    ];
    expect(rs.map((r) => ErrorBody.parse(r.json()).error)).toEqual(['not_found', 'invalid', 'unauthorized', 'forbidden', 'not_found', 'invalid']);
  });

  it('applies a global rate limit (health is exempt)', async () => {
    h = await makeApp({ RATE_LIMIT_MAX: '5' });
    for (let i = 0; i < 5; i++) expect((await h.call('GET', '/nope', { idem: false })).statusCode).toBe(404);
    const r = await h.call('GET', '/nope', { idem: false });
    expect(r.statusCode).toBe(429);
    expect(ErrorBody.parse(r.json()).error).toBe('rate_limited');
    for (let i = 0; i < 20; i++) expect((await h.call('GET', '/health', { idem: false })).statusCode).toBe(200);
  });

  it('X-Forwarded-For is ignored unless TRUST_PROXY says so (limits can\'t be dodged by spoofing)', async () => {
    let n = 0; // a different (well-formed) code each time, so only the per-IP limits can answer 429
    const hit = (xff: string) => h.call('POST', '/v1/projects/link', { body: { code: `AAAAA${'BCDEFGHJKLMN'[n++]}` }, idem: false, headers: { 'x-forwarded-for': xff } });
    h = await makeApp({ TRUST_PROXY: 'false' });
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await hit(`203.0.113.${i + 1}`)).statusCode;
    expect(last).toBe(429); // all one client as far as the server can tell
    await h.app.close();

    h = await makeApp({ TRUST_PROXY: 'true' });
    for (let i = 0; i < 12; i++) last = (await hit(`203.0.113.${i + 1}`)).statusCode;
    expect(last).toBe(404); // behind a trusted proxy each real client has its own budget
  });
});

describe('logging', () => {
  it('never logs Authorization, Idempotency-Key, passwords or request bodies', async () => {
    const lines: string[] = [];
    const stream = new Writable({ write: (c, _e, cb) => (lines.push(String(c)), cb()) });
    const env = loadEnv({ NODE_ENV: 'test', LOG_LEVEL: 'info', JWT_SECRET });
    const { app, ctx } = await buildApp({ env, store: new MemoryStore(), storage: new MemoryStorage(), logStream: stream });
    await app.ready();
    const f = await (await import('../src/domain')).createProject(ctx.store, { title: 'Secretive', clientName: 'Fatima', kind: 'website' });
    const token = await ctx.auth.signClient(f.id, 0);
    await app.inject({ method: 'POST', url: `/v1/projects/${f.id}/requests`, headers: { authorization: `Bearer ${token}`, 'idempotency-key': 'idem-key-secret-0001' }, payload: { title: 'A private request body' } });
    await app.inject({ method: 'POST', url: '/v1/admin/login', payload: { password: 'my-very-secret-password', totp: '123456' } });
    await app.close();
    const out = lines.join('');
    expect(out).toContain('"incoming request"');
    expect(out).not.toContain(token);
    expect(out).not.toContain('idem-key-secret');
    expect(out).not.toContain('my-very-secret-password');
    expect(out).not.toContain('A private request body');
  });
});
