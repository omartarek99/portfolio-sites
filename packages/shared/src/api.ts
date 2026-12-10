/**
 * The API contract: one `VizoApi` interface, implemented by
 *   - `createHttpApi` (below) — talks to apps/api over fetch (works in RN and Node), and
 *   - the app's in-memory demo adapter (apps/mobile/src/lib/demoApi.ts) — used when no API URL is set.
 * Project-scoped calls take a projectId; the client resolves that project's token via `getToken`.
 */
import type {
  Activity,
  AddFile,
  Brief,
  BriefInput,
  BriefReceipt,
  CreateRequest,
  DeviceRegistration,
  ErrorCode,
  FileItem,
  LinkResult,
  ListActivityQuery,
  ListMessagesQuery,
  Message,
  Milestone,
  MilestoneFeedback,
  MilestoneKey,
  NotificationPrefs,
  ProjectOverview,
  Role,
  SendMessage,
  Task,
  TaskAction,
  UploadRequest,
  UploadTicket,
} from './schemas';

/* ─────────────────────────── errors ─────────────────────────── */

export class ApiError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly status = 0,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'ApiError';
  }
  /** Worth queueing and retrying later (network down, 5xx, 429). Everything else is the user's/ours to fix. */
  get retryable() {
    return this.code === 'offline' || this.code === 'server' || this.code === 'rate_limited';
  }
}
export const isRetryable = (e: unknown) => e instanceof ApiError && e.retryable;

/* ─────────────────────────── interface ─────────────────────────── */

export interface VizoApi {
  /** Public — no token. `idempotencyKey` makes offline retries safe. */
  createBrief(input: BriefInput, idempotencyKey: string): Promise<BriefReceipt>;
  /** Public for purpose 'brief' (rate-limited); needs a project token for 'project'. */
  presignUpload(req: UploadRequest, projectId?: string): Promise<UploadTicket>;

  /** Exchange a 6-char project code for a signed project token + the project. */
  linkProject(code: string): Promise<LinkResult>;
  getOverview(projectId: string): Promise<ProjectOverview>;

  listTasks(projectId: string): Promise<Task[]>;
  createRequest(projectId: string, input: CreateRequest, idempotencyKey: string): Promise<Task>;
  taskAction(projectId: string, taskId: string, action: TaskAction): Promise<Task>;

  submitFeedback(projectId: string, milestone: MilestoneKey, fb: MilestoneFeedback): Promise<Milestone>;

  listFiles(projectId: string): Promise<FileItem[]>;
  addFile(projectId: string, file: AddFile): Promise<FileItem>;

  /** Newest-first page. Pass `before` (oldest createdAt you have) for older pages. */
  listMessages(projectId: string, q?: ListMessagesQuery): Promise<Message[]>;
  sendMessage(projectId: string, input: SendMessage): Promise<Message>;
  /** Toggles the caller's reaction. */
  react(projectId: string, messageId: string, emoji: string): Promise<Message>;
  setResolved(projectId: string, messageId: string, resolved: boolean): Promise<Message>;
  markRead(projectId: string, scope?: { threadKind?: string; threadId?: string }): Promise<void>;

  listActivity(projectId: string, q?: ListActivityQuery): Promise<Activity[]>;

  getPrefs(projectId: string): Promise<NotificationPrefs>;
  setPrefs(projectId: string, prefs: NotificationPrefs): Promise<NotificationPrefs>;
  registerDevice(input: DeviceRegistration): Promise<void>;
  /** Privacy: ask Omar to delete this project's client data (and unlink). */
  requestDeletion(projectId: string): Promise<void>;
}

/** Re-exported helper type for screens that only know the server's output shape of a brief. */
export type { Brief };

/* ─────────────────────────── realtime (Socket.IO) ─────────────────────────── */

/** Thread key used in socket payloads: 'general' or `${kind}:${id}`. */
export const threadKey = (t?: { kind: string; id: string } | null) => (t ? `${t.kind}:${t.id}` : 'general');

/** server → client. Client connects with `{ auth: { token } }`; the server joins it to its project room. */
export interface ServerEvents {
  'message:new': (m: Message) => void;
  'message:update': (m: Message) => void;
  'task:update': (t: Task) => void;
  'activity:new': (a: Activity) => void;
  typing: (p: { role: Role; threadKey: string; on: boolean }) => void;
  seen: (p: { threadKey: string; upTo: string }) => void;
}
/** client → server */
export interface ClientEvents {
  typing: (p: { threadKey: string; on: boolean }) => void;
}

/* ─────────────────────────── HTTP client ─────────────────────────── */

export interface HttpApiOptions {
  baseUrl: string;
  /** Returns the stored token for a project (or null). Called per request. */
  getToken: (projectId: string) => Promise<string | null> | string | null;
  /** Called on 401 so the app can drop the stale token and prompt re-linking. */
  onUnauthorized?: (projectId: string) => void;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const qs = (o?: Record<string, unknown>) => {
  const p = Object.entries(o ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return p.length ? '?' + p.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&') : '';
};

export function createHttpApi(opts: HttpApiOptions): VizoApi {
  const base = opts.baseUrl.replace(/\/+$/, '');
  const doFetch = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 15_000;

  async function call<T>(
    method: string,
    path: string,
    o: { body?: unknown; projectId?: string; idempotencyKey?: string } = {},
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (o.body !== undefined) headers['Content-Type'] = 'application/json';
    if (o.idempotencyKey) headers['Idempotency-Key'] = o.idempotencyKey;
    if (o.projectId) {
      const token = await opts.getToken(o.projectId);
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    let res: Response;
    try {
      res = await doFetch(base + path, {
        method,
        headers,
        body: o.body === undefined ? undefined : JSON.stringify(o.body),
        signal: ctl.signal,
      });
    } catch {
      throw new ApiError('offline'); // DNS/offline/timeout — all "try again later"
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      let code: ErrorCode = res.status >= 500 ? 'server' : 'invalid';
      let message: string | undefined;
      try {
        const j = (await res.json()) as { error?: ErrorCode; message?: string };
        if (j.error) code = j.error;
        message = j.message;
      } catch {
        /* non-JSON error body */
      }
      if (res.status === 401 && o.projectId) opts.onUnauthorized?.(o.projectId);
      throw new ApiError(code, res.status, message);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  const P = (id: string) => `/v1/projects/${encodeURIComponent(id)}`;

  return {
    createBrief: (body, idempotencyKey) => call('POST', '/v1/briefs', { body, idempotencyKey }),
    presignUpload: (body, projectId) => call('POST', '/v1/uploads/presign', { body, projectId }),
    linkProject: (code) => call('POST', '/v1/projects/link', { body: { code } }),
    getOverview: (id) => call('GET', `${P(id)}/overview`, { projectId: id }),
    listTasks: (id) => call('GET', `${P(id)}/tasks`, { projectId: id }),
    createRequest: (id, body, idempotencyKey) =>
      call('POST', `${P(id)}/requests`, { projectId: id, body, idempotencyKey }),
    taskAction: (id, taskId, body) =>
      call('POST', `${P(id)}/tasks/${encodeURIComponent(taskId)}/actions`, { projectId: id, body }),
    submitFeedback: (id, key, body) =>
      call('POST', `${P(id)}/milestones/${key}/feedback`, { projectId: id, body }),
    listFiles: (id) => call('GET', `${P(id)}/files`, { projectId: id }),
    addFile: (id, body) => call('POST', `${P(id)}/files`, { projectId: id, body }),
    listMessages: (id, q) => call('GET', `${P(id)}/messages${qs(q)}`, { projectId: id }),
    sendMessage: (id, body) => call('POST', `${P(id)}/messages`, { projectId: id, body }),
    react: (id, mid, emoji) =>
      call('POST', `${P(id)}/messages/${encodeURIComponent(mid)}/reactions`, { projectId: id, body: { emoji } }),
    setResolved: (id, mid, resolved) =>
      call('POST', `${P(id)}/messages/${encodeURIComponent(mid)}/resolve`, { projectId: id, body: { resolved } }),
    markRead: (id, scope) => call('POST', `${P(id)}/read`, { projectId: id, body: scope ?? {} }),
    listActivity: (id, q) => call('GET', `${P(id)}/activity${qs(q)}`, { projectId: id }),
    getPrefs: (id) => call('GET', `${P(id)}/prefs`, { projectId: id }),
    setPrefs: (id, body) => call('PUT', `${P(id)}/prefs`, { projectId: id, body }),
    registerDevice: (body) => call('POST', '/v1/devices', { projectId: body.projectId, body }),
    requestDeletion: (id) => call('DELETE', `${P(id)}/me`, { projectId: id }),
  };
}
