import type { ErrorBody, ProjectKind, Role, TaskStatus } from '@vizo/shared';
import type { LightMyRequestResponse } from 'fastify';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/auth';
import { loadEnv } from '../src/config';
import { createProject } from '../src/domain';
import { MemoryStore } from '../src/memory';
import type { PushMsg, PushSender } from '../src/notify';
import { MemoryStorage } from '../src/storage';
import type { ProjectRec, TaskRec } from '../src/store';
import { randomUUID } from '../src/util';

export const JWT_SECRET = 'test-secret-0123456789-0123456789-abcdef';
export const ADMIN_PASSWORD = 'correct horse battery staple';
export const TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export interface Opts {
  token?: string;
  body?: unknown;
  idem?: string | false;
  headers?: Record<string, string>;
  /** simulated client IP (rate limits are per IP) */
  ip?: string;
}

export async function makeApp(env: Record<string, string> = {}) {
  const store = new MemoryStore();
  const storage = new MemoryStorage();
  const pushes: PushMsg[] = [];
  const alerts: Array<{ subject: string; text: string }> = [];
  const sender: PushSender = {
    async send(m) {
      pushes.push(...m);
      return { invalid: [] };
    },
  };
  const config = loadEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    JWT_SECRET,
    ADMIN_PASSWORD_HASH: await hashPassword(ADMIN_PASSWORD),
    ADMIN_TOTP_SECRET: TOTP_SECRET,
    ...env,
  });
  const { app, ctx } = await buildApp({
    env: config,
    store,
    storage,
    sender,
    alert: async (subject, text) => void alerts.push({ subject, text }),
  });
  await app.ready();

  /** every realtime event the API emits, in order */
  const events: Array<{ projectId: string; event: string; payload: unknown }> = [];
  const emit = ctx.rt.emit.bind(ctx.rt);
  ctx.rt.emit = ((projectId: string, event: string, ...args: unknown[]) => {
    events.push({ projectId, event, payload: args[0] });
    (emit as (...x: unknown[]) => void)(projectId, event, ...args);
  }) as typeof ctx.rt.emit;

  const call = (method: Method, url: string, o: Opts = {}): Promise<LightMyRequestResponse> => {
    const headers: Record<string, string> = { ...o.headers };
    if (o.token) headers.authorization = `Bearer ${o.token}`;
    if (o.idem !== false && method === 'POST') headers['idempotency-key'] ??= o.idem ?? randomUUID();
    return app.inject({ method, url, headers, payload: o.body as object | undefined, remoteAddress: o.ip });
  };

  const h = {
    app,
    ctx,
    store,
    storage,
    pushes,
    alerts,
    events,
    call,
    json: <T = unknown>(r: LightMyRequestResponse) => r.json() as T,
    err: (r: LightMyRequestResponse) => r.json<ErrorBody>().error,
    /** a project with a spread of tasks; returns its record + a valid client token */
    async project(kind: ProjectKind = 'website', title = 'Test project') {
      const p = await createProject(store, { title, clientName: 'Fatima', kind });
      return { p, token: await ctx.auth.signClient(p.id, p.tokenVersion) };
    },
    adminToken: async () => (await ctx.auth.signAdmin()).token,
    /** registers a push device for the project */
    device: (projectId: string, token = 'fcm-token-0123456789', locale: 'en' | 'ar' = 'en') =>
      store.upsertDevice({ token, projectId, locale, platform: 'android', createdAt: new Date().toISOString() }),
    /** simulates the client's direct upload to the bucket for a ticket the API issued */
    async upload(token: string, o: { name?: string; type?: string; size?: number; purpose?: 'brief' | 'project'; put?: boolean } = {}) {
      const body = { name: o.name ?? 'logo.png', type: o.type ?? 'image/png', size: o.size ?? 1234, purpose: o.purpose ?? 'project' };
      const r = await call('POST', '/v1/uploads/presign', { token: body.purpose === 'project' ? token : undefined, body, idem: false });
      const t = r.json<{ key: string }>();
      if (r.statusCode === 200 && o.put !== false) storage.put(t.key, body.size, body.type);
      return { ...body, key: t.key, res: r };
    },
  };
  return h;
}
export type H = Awaited<ReturnType<typeof makeApp>>;

let n = 0;
export async function addTask(
  h: H,
  p: ProjectRec,
  o: Partial<TaskRec> = {},
): Promise<TaskRec> {
  const seq = await h.store.nextTaskSeq(p.id);
  const t = new Date().toISOString();
  n++;
  const rec: TaskRec = {
    id: `tsk_t${seq}_${n}`,
    key: `VZ-${seq}`,
    projectId: p.id,
    title: 'A task',
    status: 'todo' as TaskStatus,
    priority: 'medium',
    labels: [],
    assignee: 'omar' as Role,
    checklist: [],
    attachments: [],
    isRequest: false,
    order: 1000 + seq,
    createdAt: t,
    updatedAt: t,
    visibleToClient: true,
    lastActor: 'omar',
    ...o,
  };
  await h.store.insertTask(rec);
  return rec;
}

/** Each fixture project starts empty (no starter tasks), then gets: review task, checklist task (client + omar items), internal task. */
export async function fixture(h: H, title?: string) {
  const { p, token } = await h.project('website', title);
  for (const t of await h.store.listTasks(p.id)) await h.store.deleteTask(p.id, t.id);
  const review = await addTask(h, p, { title: 'Homepage design', status: 'client_review' });
  const check = await addTask(h, p, {
    title: 'Send assets',
    assignee: 'client',
    checklist: [
      { id: 'c_client', text: 'Logo', done: false, assignee: 'client' },
      { id: 'c_omar', text: 'Wireframe', done: false, assignee: 'omar' },
    ],
  });
  const internal = await addTask(h, p, { title: 'Invoice', visibleToClient: false });
  return { p, token, review, check, internal };
}

/** Every registered `METHOD /full/path` (HEAD/OPTIONS dropped), rebuilt from Fastify's radix-tree printout. */
export function routesOf(app: H['app']): string[] {
  const out: string[] = [];
  const stack: string[] = [];
  for (const line of app.printRoutes({ commonPrefix: false }).split('\n')) {
    const m = /^((?:│   |    )*)(?:├── |└── )(.*?)(?: \(([A-Z, ]+)\))?$/.exec(line);
    if (!m) continue;
    const depth = m[1]!.length / 4;
    stack[depth] = (stack[depth - 1] ?? '') + m[2]!;
    stack.length = depth + 1;
    for (const method of (m[3] ?? '').split(', ')) if (method && method !== 'HEAD' && method !== 'OPTIONS') out.push(`${method} ${stack[depth]}`);
  }
  return out.sort();
}
