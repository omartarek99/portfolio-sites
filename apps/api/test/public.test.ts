import { BriefReceipt, LinkResult, PROJECT_CODE_RE, REF_CODE_RE, UploadTicket } from '@vizo/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { S3Storage } from '../src/storage';
import { makeApp, type H } from './helpers';

let h: H;
afterEach(() => h.app.close());

const brief = (over: object = {}) => ({ service: 'website', budget: '500-1000', deadline: 'month', name: 'Fatima', details: 'A bakery site', locale: 'en', ...over });

describe('POST /v1/briefs', () => {
  it('creates a brief, returns a receipt, alerts Omar', async () => {
    h = await makeApp();
    const r = await h.call('POST', '/v1/briefs', { body: brief() });
    expect(r.statusCode).toBe(201);
    const receipt = BriefReceipt.parse(r.json());
    expect(receipt.refCode).toMatch(REF_CODE_RE);
    const stored = await h.store.listBriefs({ limit: 10 });
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ refCode: receipt.refCode, status: 'new', name: 'Fatima' });
    await new Promise((r2) => setImmediate(r2));
    expect(h.alerts).toHaveLength(1);
    expect(h.alerts[0]!.subject).toContain(receipt.refCode);
  });

  it('requires an Idempotency-Key header', async () => {
    h = await makeApp();
    const r = await h.call('POST', '/v1/briefs', { body: brief(), idem: false });
    expect(r.statusCode).toBe(400);
    expect(h.err(r)).toBe('invalid');
    const bad = await h.call('POST', '/v1/briefs', { body: brief(), idem: 'short' });
    expect(bad.statusCode).toBe(400);
  });

  it('is idempotent: a retry returns the original receipt and creates nothing new', async () => {
    h = await makeApp();
    const idem = 'retry-key-0001';
    const a = await h.call('POST', '/v1/briefs', { body: brief(), idem });
    const b = await h.call('POST', '/v1/briefs', { body: brief(), idem });
    expect(b.statusCode).toBe(201);
    expect(b.json()).toEqual(a.json());
    expect(await h.store.listBriefs({ limit: 10 })).toHaveLength(1);
    await new Promise((r) => setImmediate(r));
    expect(h.alerts).toHaveLength(1);
    const c = await h.call('POST', '/v1/briefs', { body: brief(), idem: 'retry-key-0002' });
    expect(c.json<{ refCode: string }>().refCode).not.toBe(a.json<{ refCode: string }>().refCode);
  });

  it('parallel retries with one key create one brief', async () => {
    h = await makeApp();
    const rs = await Promise.all(Array.from({ length: 5 }, () => h.call('POST', '/v1/briefs', { body: brief(), idem: 'parallel-key-1' })));
    expect(await h.store.listBriefs({ limit: 10 })).toHaveLength(1);
    expect(rs.filter((r) => r.statusCode === 201).length).toBeGreaterThanOrEqual(1);
    expect(rs.every((r) => [201, 409].includes(r.statusCode))).toBe(true);
  });

  it.each([
    ['unknown service', { service: 'seo' }],
    ['unknown budget', { budget: 'lots' }],
    ['bad locale', { locale: 'fr' }],
    ['name too long', { name: 'x'.repeat(81) }],
    ['details too long', { details: 'x'.repeat(2001) }],
    ['too many files', { files: Array.from({ length: 4 }, (_, i) => ({ key: `briefs/00000000-0000-4000-8000-00000000000${i}/a.png`, name: 'a.png', size: 10, type: 'image/png' })) }],
    ['file over 10 MB', { files: [{ key: 'briefs/00000000-0000-4000-8000-000000000000/a.png', name: 'a.png', size: 10 * 1024 * 1024 + 1, type: 'image/png' }] }],
    ['disallowed file type', { files: [{ key: 'briefs/00000000-0000-4000-8000-000000000000/a.svg', name: 'a.svg', size: 10, type: 'image/svg+xml' }] }],
  ])('rejects %s', async (_n, over) => {
    h = await makeApp();
    const r = await h.call('POST', '/v1/briefs', { body: brief(over) });
    expect(r.statusCode).toBe(400);
    expect(h.err(r)).toBe('invalid');
    expect(await h.store.listBriefs({ limit: 10 })).toHaveLength(0);
  });

  it('only accepts files that exist under this brief prefix with the signed size and type', async () => {
    h = await makeApp();
    const up = await h.upload('', { purpose: 'brief', name: 'logo.png', size: 500 });
    const file = { key: up.key, name: 'logo.png', size: 500, type: 'image/png' };
    const bad = async (f: object) => (await h.call('POST', '/v1/briefs', { body: brief({ files: [f] }) })).statusCode;
    expect(await bad({ ...file, size: 501 })).toBe(400); // size differs from what was uploaded
    expect(await bad({ ...file, type: 'application/pdf' })).toBe(400);
    expect(await bad({ ...file, key: 'briefs/00000000-0000-4000-8000-000000000000/ghost.png' })).toBe(400); // never uploaded
    expect(await bad({ ...file, key: 'projects/prj_x/00000000-0000-4000-8000-000000000000/a.png' })).toBe(400); // other prefix
    expect(await bad({ ...file, key: 'briefs/../secret.png' })).toBe(400);
    expect(await bad({ ...file, key: `${up.key}/../../x.png` })).toBe(400);
    const ok = await h.call('POST', '/v1/briefs', { body: brief({ files: [file] }) });
    expect(ok.statusCode).toBe(201);
    expect((await h.store.listBriefs({ limit: 1 }))[0]!.files).toEqual([file]);
  });

  it('a failing alert channel does not fail the request', async () => {
    h = await makeApp();
    h.ctx.alert = async () => {
      throw new Error('resend is down');
    };
    const r = await h.call('POST', '/v1/briefs', { body: brief() });
    expect(r.statusCode).toBe(201);
  });

  it('is rate limited to 10 per hour per IP', async () => {
    h = await makeApp();
    for (let i = 0; i < 10; i++) expect((await h.call('POST', '/v1/briefs', { body: brief() })).statusCode).toBe(201);
    const r = await h.call('POST', '/v1/briefs', { body: brief() });
    expect(r.statusCode).toBe(429);
    expect(h.err(r)).toBe('rate_limited');
    expect((await h.call('POST', '/v1/briefs', { body: brief(), ip: '10.9.9.9' })).statusCode).toBe(201); // other IP unaffected
  });
});

describe('POST /v1/uploads/presign', () => {
  it('issues a brief upload ticket under briefs/<uuid>/ with a sanitised name', async () => {
    h = await makeApp();
    const r = await h.call('POST', '/v1/uploads/presign', { body: { name: '../../my logo (1).png', type: 'image/png', size: 2048, purpose: 'brief' }, idem: false });
    expect(r.statusCode).toBe(200);
    const t = UploadTicket.parse(r.json());
    expect(t.key).toMatch(/^briefs\/[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/);
    expect(t.key).not.toContain('..');
    expect(t.headers['Content-Type']).toBe('image/png');
    expect(t.url).toContain('size=2048');
    expect(Date.parse(t.expiresAt)).toBeGreaterThan(Date.now());
  });

  it.each([
    ['over 10 MB', { size: 10 * 1024 * 1024 + 1 }],
    ['zero bytes', { size: 0 }],
    ['negative', { size: -5 }],
    ['fractional', { size: 1.5 }],
    ['svg', { type: 'image/svg+xml' }],
    ['html', { type: 'text/html' }],
    ['executable', { type: 'application/x-msdownload' }],
    ['unknown purpose', { purpose: 'admin' }],
    ['empty name', { name: '' }],
  ])('rejects %s', async (_n, over) => {
    h = await makeApp();
    const r = await h.call('POST', '/v1/uploads/presign', { body: { name: 'a.png', type: 'image/png', size: 10, purpose: 'brief', ...over }, idem: false });
    expect(r.statusCode).toBe(400);
  });

  it('accepts exactly 10 MB', async () => {
    h = await makeApp();
    const r = await h.call('POST', '/v1/uploads/presign', { body: { name: 'a.pdf', type: 'application/pdf', size: 10 * 1024 * 1024, purpose: 'brief' }, idem: false });
    expect(r.statusCode).toBe(200);
  });

  it("purpose 'project' needs a project token and lands under that project's prefix", async () => {
    h = await makeApp();
    const { p, token } = await h.project();
    const body = { name: 'a.png', type: 'image/png', size: 10, purpose: 'project' };
    expect((await h.call('POST', '/v1/uploads/presign', { body, idem: false })).statusCode).toBe(401);
    expect((await h.call('POST', '/v1/uploads/presign', { body, token: 'garbage.garbage.garbage', idem: false })).statusCode).toBe(401);
    const adm = await h.adminToken();
    expect((await h.call('POST', '/v1/uploads/presign', { body, token: adm, idem: false })).statusCode).toBe(401);
    const r = await h.call('POST', '/v1/uploads/presign', { body, token, idem: false });
    expect(r.statusCode).toBe(200);
    expect(r.json<{ key: string }>().key.startsWith(`projects/${p.id}/`)).toBe(true);
  });

  it('is rate limited to 30 per 10 minutes', async () => {
    h = await makeApp();
    const body = { name: 'a.png', type: 'image/png', size: 10, purpose: 'brief' };
    for (let i = 0; i < 30; i++) expect((await h.call('POST', '/v1/uploads/presign', { body, idem: false })).statusCode).toBe(200);
    expect((await h.call('POST', '/v1/uploads/presign', { body, idem: false })).statusCode).toBe(429);
  });
});

describe('S3 presigned PUT', () => {
  it('signs Content-Type and Content-Length so the size and type cannot be changed', async () => {
    const s = new S3Storage('vizo', { endpoint: 'https://files.example.test', region: 'us-east-1', accessKey: 'AKIATESTTESTTESTTEST', secretKey: 'secret-secret-secret-secret' });
    const { url, headers } = await s.presignPut('briefs/00000000-0000-4000-8000-000000000000/a.png', 'image/png', 4096, 300);
    const u = new URL(url);
    expect(u.origin).toBe('https://files.example.test');
    expect(u.pathname).toBe('/vizo/briefs/00000000-0000-4000-8000-000000000000/a.png');
    const signed = (u.searchParams.get('X-Amz-SignedHeaders') ?? '').split(';');
    expect(signed).toEqual(expect.arrayContaining(['content-length', 'content-type', 'host']));
    expect(u.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(headers).toEqual({ 'Content-Type': 'image/png' });
    expect(url).not.toContain('secret-secret');
  });
});

describe('POST /v1/projects/link', () => {
  it('links by code (case/space/dash tolerant) and returns a signed token + project', async () => {
    h = await makeApp();
    const { p } = await h.project();
    for (const code of [p.code, p.code.toLowerCase(), `${p.code.slice(0, 3)}-${p.code.slice(3)}`, ` ${p.code.slice(0, 2)} ${p.code.slice(2)} `]) {
      const r = await h.call('POST', '/v1/projects/link', { body: { code }, idem: false });
      expect(r.statusCode).toBe(200);
      const res = LinkResult.parse(r.json());
      expect(res.project).toMatchObject({ id: p.id, code: p.code });
      expect(PROJECT_CODE_RE.test(res.project.code)).toBe(true);
      const claims = await h.ctx.auth.verifyClient(res.token);
      expect(claims?.projectId).toBe(p.id);
      expect((claims!.exp - Date.now() / 1000) / 86400).toBeGreaterThan(89); // 90-day client tokens
    }
  });

  it('gives the identical 404 for unknown, malformed and deleted codes', async () => {
    h = await makeApp();
    const { p } = await h.project();
    await h.store.updateProject(p.id, { deletionRequestedAt: new Date().toISOString() });
    const res = [];
    for (const code of ['ZZZZZZ', 'abc', '000000', '!!!', 'A'.repeat(31), p.code]) {
      const r = await h.call('POST', '/v1/projects/link', { body: { code }, idem: false, ip: `10.0.0.${res.length + 1}` });
      res.push([r.statusCode, r.body]);
    }
    expect(new Set(res.map((x) => JSON.stringify(x))).size).toBe(1);
    expect(res[0]![0]).toBe(404);
    expect(JSON.parse(res[0]![1] as string)).toEqual({ error: 'not_found', message: 'not found' });
  });

  it('validates the body', async () => {
    h = await makeApp();
    for (const body of [{}, { code: 5 }, { code: '' }, { code: 'x'.repeat(33) }]) {
      expect((await h.call('POST', '/v1/projects/link', { body, idem: false })).statusCode).toBe(400);
    }
  });

  it('rate limits guessing per IP (8 misses) ...', async () => {
    h = await makeApp();
    const { p } = await h.project();
    for (let i = 0; i < 8; i++) expect((await h.call('POST', '/v1/projects/link', { body: { code: 'ZZZZZ' + i }, idem: false })).statusCode).toBe(404);
    const r = await h.call('POST', '/v1/projects/link', { body: { code: 'ZZZZZZ' }, idem: false });
    expect(r.statusCode).toBe(429);
    expect(h.err(r)).toBe('rate_limited');
    // ... even the right code from the same IP waits; another IP is fine
    expect((await h.call('POST', '/v1/projects/link', { body: { code: p.code }, idem: false })).statusCode).toBe(429);
    expect((await h.call('POST', '/v1/projects/link', { body: { code: p.code }, idem: false, ip: '10.1.1.1' })).statusCode).toBe(200);
  });

  it('... and per code across IPs (10 per 10 minutes)', async () => {
    h = await makeApp();
    const { p } = await h.project();
    for (let i = 0; i < 10; i++) expect((await h.call('POST', '/v1/projects/link', { body: { code: p.code }, idem: false, ip: `10.2.0.${i}` })).statusCode).toBe(200);
    expect((await h.call('POST', '/v1/projects/link', { body: { code: p.code }, idem: false, ip: '10.2.0.99' })).statusCode).toBe(429);
  });
});

describe('GET /health', () => {
  it('reports ok, and 503 when the store is down', async () => {
    h = await makeApp();
    expect(JSON.parse((await h.call('GET', '/health')).body)).toEqual({ ok: true });
    h.store.ping = async () => {
      throw new Error('db down');
    };
    const r = await h.call('GET', '/health');
    expect(r.statusCode).toBe(503);
    expect(r.body).not.toContain('db down');
  });
});
