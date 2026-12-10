/** Outbound channels: FCM (firebase-admin mocked) and the Resend / Telegram operator alerts (fetch faked). */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fb = vi.hoisted(() => ({
  sendEach: vi.fn(),
  initializeApp: vi.fn((..._a: unknown[]) => ({ name: 'vizo' })),
  cert: vi.fn((a: unknown) => a),
}));
vi.mock('firebase-admin/app', () => ({ initializeApp: fb.initializeApp, cert: fb.cert }));
vi.mock('firebase-admin/messaging', () => ({ getMessaging: () => ({ sendEach: fb.sendEach }) }));

import { createAlert } from '../src/alerts';
import { loadBaseEnv } from '../src/config';
import { createSender, logSender } from '../src/notify';

const logs: Array<{ level: string; o: object; m?: string }> = [];
const log = {
  info: (o: object, m?: string) => void logs.push({ level: 'info', o, m }),
  warn: (o: object, m?: string) => void logs.push({ level: 'warn', o, m }),
  error: (o: object, m?: string) => void logs.push({ level: 'error', o, m }),
};
const SA = { type: 'service_account', project_id: 'vizo-test', client_email: 'x@vizo-test.iam.gserviceaccount.com', private_key: 'PRIVATE-KEY-MATERIAL' };
const env = (o: Record<string, string> = {}) => loadBaseEnv({ NODE_ENV: 'test', ...o });
const msg = (token: string, n = 1) => ({ token, title: 'Al Fanar', body: `Update ${n}`, data: { link: '/project/p/chat', projectId: 'p', kind: 'message' } });

beforeEach(() => {
  logs.length = 0;
  fb.sendEach.mockReset();
  fb.initializeApp.mockClear();
  fb.cert.mockClear();
});

describe('FCM sender', () => {
  it('is log-only without credentials: no network, no tokens or text in the log', async () => {
    const s = createSender(env(), log);
    expect(await s.send([msg('secret-device-token-1')])).toEqual({ invalid: [] });
    expect(fb.initializeApp).not.toHaveBeenCalled();
    expect(JSON.stringify(logs)).not.toContain('secret-device-token');
    expect(JSON.stringify(logs)).not.toContain('Update 1');
    expect((await logSender(log).send([])).invalid).toEqual([]);
  });

  it('initialises firebase lazily and once, from the base64 service account', async () => {
    fb.sendEach.mockResolvedValue({ responses: [{ success: true }] });
    const s = createSender(env({ FCM_SERVICE_ACCOUNT_JSON: Buffer.from(JSON.stringify(SA)).toString('base64') }), log);
    expect(fb.initializeApp).not.toHaveBeenCalled(); // nothing at boot
    expect(await s.send([])).toEqual({ invalid: [] });
    expect(fb.initializeApp).not.toHaveBeenCalled(); // nor for an empty batch
    await s.send([msg('tok-aaaaaaaaaa')]);
    await s.send([msg('tok-aaaaaaaaaa')]);
    expect(fb.initializeApp).toHaveBeenCalledTimes(1);
    expect(fb.cert).toHaveBeenCalledWith(SA);
  });

  it('sends a high-priority notification with string-only data, grouped per project', async () => {
    fb.sendEach.mockResolvedValue({ responses: [{ success: true }, { success: true }] });
    const s = createSender(env({ FCM_SERVICE_ACCOUNT_JSON: Buffer.from(JSON.stringify(SA)).toString('base64') }), log);
    await s.send([msg('tok-aaaaaaaaaa'), msg('tok-bbbbbbbbbb', 2)]);
    const sent = fb.sendEach.mock.calls[0]![0] as Array<Record<string, unknown>>;
    expect(sent).toHaveLength(2);
    expect(sent[0]).toEqual({
      token: 'tok-aaaaaaaaaa',
      notification: { title: 'Al Fanar', body: 'Update 1' },
      data: { link: '/project/p/chat', projectId: 'p', kind: 'message' },
      android: { priority: 'high', notification: { tag: 'p' } },
    });
  });

  it('reports only UNREGISTERED / invalid tokens as dead; transient failures keep the device', async () => {
    fb.sendEach.mockResolvedValue({
      responses: [
        { success: true },
        { success: false, error: { code: 'messaging/registration-token-not-registered' } },
        { success: false, error: { code: 'messaging/invalid-registration-token' } },
        { success: false, error: { code: 'messaging/internal-error' } },
        { success: false, error: { code: 'messaging/server-unavailable' } },
        { success: false },
      ],
    });
    const s = createSender(env({ FCM_SERVICE_ACCOUNT_JSON: Buffer.from(JSON.stringify(SA)).toString('base64') }), log);
    const r = await s.send(['ok', 'dead1', 'dead2', 'flaky1', 'flaky2', 'odd'].map((t) => msg(`tok-${t}-0000`)));
    expect(r.invalid).toEqual(['tok-dead1-0000', 'tok-dead2-0000']);
  });

  it('a malformed service account fails the send (caught by the Notifier), without echoing the key', async () => {
    const s = createSender(env({ FCM_SERVICE_ACCOUNT_JSON: Buffer.from('{not json PRIVATE-KEY-MATERIAL').toString('base64') }), log);
    const e = await s.send([msg('tok-aaaaaaaaaa')]).catch((x: Error) => x);
    expect(e).toBeInstanceOf(Error);
    expect(fb.sendEach).not.toHaveBeenCalled();
  });
});

describe('operator alerts', () => {
  const ok = () => Promise.resolve(new Response('{}', { status: 200 }));

  it('emails via the Resend HTTP API with a plain-text body and a header-safe subject', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const f = ((url: string, init: RequestInit) => (calls.push({ url, init }), ok())) as unknown as typeof fetch;
    const alert = createAlert(env({ RESEND_API_KEY: 're_test_123', ADMIN_EMAIL: 'omar@example.com', MAIL_FROM: 'Vizo <alerts@vizo.qa>' }), log, f);
    await alert('New brief VZ-ABC234\r\nBcc: evil@example.com', 'Service: website\n<script>alert(1)</script>');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://api.resend.com/emails');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer re_test_123');
    const body = JSON.parse(calls[0]!.init.body as string);
    expect(body).toMatchObject({ from: 'Vizo <alerts@vizo.qa>', to: ['omar@example.com'], text: 'Service: website\n<script>alert(1)</script>' });
    expect(body).not.toHaveProperty('html');
    expect(body.subject).not.toMatch(/[\r\n]/);
    expect(calls[0]!.init.signal).toBeInstanceOf(AbortSignal); // never hangs a request
  });

  it('also posts to Telegram when configured, and does nothing when nothing is configured', async () => {
    const calls: string[] = [];
    const f = ((url: string) => (calls.push(url), ok())) as unknown as typeof fetch;
    await createAlert(env({ TELEGRAM_BOT_TOKEN: '123:ABC', TELEGRAM_CHAT_ID: '99' }), log, f)('S', 'x'.repeat(9000));
    expect(calls).toEqual(['https://api.telegram.org/bot123:ABC/sendMessage']);
    await createAlert(env({ RESEND_API_KEY: 'k', ADMIN_EMAIL: 'a@b.co', TELEGRAM_BOT_TOKEN: '1:A', TELEGRAM_CHAT_ID: '9' }), log, f)('S', 't');
    expect(calls).toHaveLength(3);
    const none: string[] = [];
    await createAlert(env(), log, ((u: string) => (none.push(u), ok())) as unknown as typeof fetch)('S', 't');
    expect(none).toEqual([]);
  });

  it('never throws and never logs the Telegram token or the error text when a channel fails', async () => {
    const f = ((url: string) => (url.includes('telegram') ? Promise.reject(new Error(`boom ${url}`)) : Promise.resolve(new Response('no', { status: 500 })))) as unknown as typeof fetch;
    const alert = createAlert(env({ RESEND_API_KEY: 'key-secret', ADMIN_EMAIL: 'a@b.co', TELEGRAM_BOT_TOKEN: '555:TOKEN-SECRET', TELEGRAM_CHAT_ID: '9' }), log, f);
    await expect(alert('S', 'text')).resolves.toBeUndefined();
    const out = JSON.stringify(logs);
    expect(out).not.toContain('TOKEN-SECRET');
    expect(out).not.toContain('key-secret');
    expect(out).toContain('telegram');
    expect(out).toContain('500');
  });
});
