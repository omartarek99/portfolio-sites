/** Socket.IO against a real listening port (ephemeral), with real socket.io-client sockets. */
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import { addTask, fixture, makeApp, type H } from './helpers';

let h: H;
let url = '';
const open: Socket[] = [];

afterEach(async () => {
  for (const s of open.splice(0)) s.close();
  await h.app.close();
});

async function boot() {
  h = await makeApp();
  await h.app.listen({ port: 0, host: '127.0.0.1' });
  url = `http://127.0.0.1:${(h.app.server.address() as AddressInfo).port}`;
}

interface Seen {
  event: string;
  args: unknown[];
}
interface Conn {
  socket: Socket;
  seen: Seen[];
  of: (event: string) => unknown[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Connects and resolves once the server accepted the handshake; rejects with the server's error message. */
function connect(auth: object): Promise<Conn> {
  const socket = io(url, { auth, transports: ['websocket'], reconnection: false, forceNew: true });
  open.push(socket);
  const seen: Seen[] = [];
  socket.onAny((event: string, ...args: unknown[]) => void seen.push({ event, args }));
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve({ socket, seen, of: (e) => seen.filter((x) => x.event === e).map((x) => x.args[0]) }));
    socket.once('connect_error', (e) => reject(e));
  });
}

/** Resolves once `c` has seen `n` events of that name (or fails after 2 s). */
async function until(c: Conn, event: string, n = 1) {
  for (let i = 0; i < 100; i++) {
    if (c.of(event).length >= n) return c.of(event);
    await sleep(20);
  }
  throw new Error(`timed out waiting for ${event} (saw ${c.seen.map((s) => s.event).join(',') || 'nothing'})`);
}

const post = (id: string, token: string, body: string, extra: object = {}) =>
  h.call('POST', `/v1/admin/projects/${id}/messages`, { token, body: { clientMsgId: 'rt-' + Math.random().toString(36).slice(2, 12), body, ...extra }, idem: false });

describe('handshake', () => {
  it('rejects missing, malformed, foreign and revoked tokens', async () => {
    await boot();
    const f = await fixture(h);
    const admin = await h.adminToken();
    const gone = await h.project('website', 'Gone');
    await h.store.updateProject(gone.p.id, { tokenVersion: 1 });
    const bad: Array<[string, object]> = [
      ['no auth', {}],
      ['not a string', { token: 42 }],
      ['garbage', { token: 'nope' }],
      ['huge', { token: 'a'.repeat(5000) }],
      ['admin token without projectId', { token: admin }],
      ['admin token with unknown project', { token: admin, projectId: 'prj_nope' }],
      ['admin token with a malformed project id', { token: admin, projectId: '../x' }],
      ['revoked client token', { token: gone.token }],
      ['stale tokenVersion', { token: await h.ctx.auth.signClient(f.p.id, 99) }],
    ];
    for (const [name, auth] of bad) await expect(connect(auth), name).rejects.toThrow('unauthorized');
  });

  it('accepts a project token, and an admin token + projectId', async () => {
    await boot();
    const f = await fixture(h);
    const c = await connect({ token: f.token });
    const a = await connect({ token: await h.adminToken(), projectId: f.p.id });
    expect(c.socket.connected && a.socket.connected).toBe(true);
  });
});

describe('rooms', () => {
  it('events only reach the sockets of their own project', async () => {
    await boot();
    const [a, b] = [await fixture(h, 'A'), await fixture(h, 'B')];
    const admin = await h.adminToken();
    const ca = await connect({ token: a.token });
    const cb = await connect({ token: b.token });
    const oa = await connect({ token: admin, projectId: a.p.id });

    // Omar writes to A
    const m = (await post(a.p.id, admin, 'hello A')).json<{ id: string; body: string }>();
    expect((await until(ca, 'message:new'))[0]).toMatchObject({ id: m.id, body: 'hello A', projectId: a.p.id });
    await until(oa, 'message:new');

    // A's client writes, reacts; Omar's socket sees it
    const sent = (await h.call('POST', `/v1/projects/${a.p.id}/messages`, { token: a.token, body: { clientMsgId: 'rt-client-0001', body: 'from client' }, idem: false })).json<{ id: string }>();
    await until(oa, 'message:new', 2);
    await h.call('POST', `/v1/projects/${a.p.id}/messages/${sent.id}/reactions`, { token: a.token, body: { emoji: '👍' }, idem: false });
    expect((await until(oa, 'message:update'))[0]).toMatchObject({ id: sent.id });

    // task moves + activity
    await h.call('POST', `/v1/admin/projects/${a.p.id}/tasks/${a.check.id}/move`, { token: admin, body: { status: 'in_progress' }, idem: false });
    expect((await until(ca, 'task:update'))[0]).toMatchObject({ id: a.check.id, status: 'in_progress' });
    expect((await until(ca, 'activity:new'))[0]).toMatchObject({ projectId: a.p.id, type: 'task_moved' });

    // client reads -> seen
    await h.call('POST', `/v1/projects/${a.p.id}/read`, { token: a.token, body: {}, idem: false });
    expect((await until(oa, 'seen'))[0]).toMatchObject({ threadKey: 'general' });

    await sleep(150); // B's socket must have heard nothing at all
    expect(cb.seen).toEqual([]);
    for (const e of [...ca.seen, ...oa.seen]) expect(JSON.stringify(e.args)).not.toContain(b.p.id);
  });

  it('internal tasks are never broadcast', async () => {
    await boot();
    const f = await fixture(h);
    const admin = await h.adminToken();
    const c = await connect({ token: f.token });
    await h.call('POST', `/v1/admin/projects/${f.p.id}/tasks/${f.internal.id}/move`, { token: admin, body: { status: 'done' }, idem: false });
    await h.call('PATCH', `/v1/admin/projects/${f.p.id}/tasks/${f.internal.id}`, { token: admin, body: { title: 'Renamed invoice' }, idem: false });
    const visible = await addTask(h, f.p, { title: 'Shown' });
    await h.call('POST', `/v1/admin/projects/${f.p.id}/tasks/${visible.id}/move`, { token: admin, body: { status: 'in_progress' }, idem: false });
    await until(c, 'task:update');
    await sleep(100);
    const tasks = c.of('task:update') as Array<{ id: string }>;
    expect(tasks.map((t) => t.id)).toEqual([visible.id]);
    expect(JSON.stringify(c.seen)).not.toContain('Invoice');
    expect(JSON.stringify(c.seen)).not.toContain('visibleToClient');
  });

  it('relays typing to the other sockets in the room only', async () => {
    await boot();
    const [a, b] = [await fixture(h, 'A'), await fixture(h, 'B')];
    const ca = await connect({ token: a.token });
    const oa = await connect({ token: await h.adminToken(), projectId: a.p.id });
    const cb = await connect({ token: b.token });

    ca.socket.emit('typing', { threadKey: 'general', on: true });
    expect((await until(oa, 'typing'))[0]).toEqual({ role: 'client', threadKey: 'general', on: true }); // role comes from the token, not the payload
    oa.socket.emit('typing', { threadKey: 'task:tsk_1', on: false });
    expect((await until(ca, 'typing'))[0]).toEqual({ role: 'omar', threadKey: 'task:tsk_1', on: false });

    // malformed payloads are dropped; spoofed role is ignored
    for (const bad of [null, 'x', {}, { threadKey: '', on: true }, { threadKey: 'x'.repeat(101), on: true }, { threadKey: 'general', on: 'yes' }, { threadKey: 'general', on: true, role: 'omar' }]) ca.socket.emit('typing', bad);
    await sleep(150);
    expect(oa.of('typing')).toHaveLength(2); // the one valid message + the extra-key one (extra keys are stripped, role stays 'client')
    expect((oa.of('typing')[1] as { role: string }).role).toBe('client');
    expect(ca.of('typing')).toHaveLength(1); // never echoed to the sender
    expect(cb.seen).toEqual([]);
  });

  it('rate-limits typing floods', async () => {
    await boot();
    const f = await fixture(h);
    const c = await connect({ token: f.token });
    const o = await connect({ token: await h.adminToken(), projectId: f.p.id });
    for (let i = 0; i < 60; i++) c.socket.emit('typing', { threadKey: 'general', on: i % 2 === 0 });
    await sleep(300);
    expect(o.of('typing').length).toBe(20);
  });
});

describe('revocation', () => {
  it('DELETE /me drops the live sockets of that project only', async () => {
    await boot();
    const [a, b] = [await fixture(h, 'A'), await fixture(h, 'B')];
    const ca = await connect({ token: a.token });
    const cb = await connect({ token: b.token });
    await h.call('DELETE', `/v1/projects/${a.p.id}/me`, { token: a.token });
    for (let i = 0; i < 50 && ca.socket.connected; i++) await sleep(20);
    expect(ca.socket.connected).toBe(false);
    expect(cb.socket.connected).toBe(true);
    await expect(connect({ token: a.token })).rejects.toThrow('unauthorized');
  });
});
