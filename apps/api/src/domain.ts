/** Rules and presenters shared by the client routes, the admin routes, the worker and the CLI. */
import {
  Activity,
  FileItem,
  MILESTONE_KEYS,
  Message,
  Project,
  Task,
  UploadTicket,
  makeCode,
  parseMentions,
  percentDone,
  threadKey,
  type Actor,
  type ActivityType,
  type Locale,
  type ProjectKind,
  type Role,
  type SendMessage,
  type ThreadRef,
  type UploadRequest,
} from '@vizo/shared';
import type { z } from 'zod';
import type { Ctx } from './ctx';
import { DuplicateError, fail } from './errors';
import { TEMPLATES } from './templates';
import { TASKS_KEY, type FileRec, type MessageRec, type ProjectRec, type Store, type TaskRec } from './store';
import { isBriefKey, isProjectKey, newId, nowIso, randomInt } from './util';

/* ─────────────── presenters: always go through the shared Zod schemas, which also strips internal fields ─────────────── */

export const clientTasks = async (store: Store, projectId: string) => (await store.listTasks(projectId)).filter((t) => t.visibleToClient);

export const toTask = (t: TaskRec): Task => Task.parse(t);

export const toMessage = (m: MessageRec, seenByOther = false): Message => Message.parse({ ...m, seenByOther });

export async function toProject(ctx: Pick<Ctx, 'store'>, p: ProjectRec, visibleTasks?: TaskRec[]): Promise<Project> {
  const tasks = visibleTasks ?? (await clientTasks(ctx.store, p.id));
  const tasksSeen = (await ctx.store.listReads(p.id)).find((r) => r.role === 'client' && r.threadKey === TASKS_KEY)?.at ?? '';
  return Project.parse({
    ...p,
    percentDone: percentDone(tasks),
    unread: {
      chat: await ctx.store.countUnread(p.id, 'client'),
      // changed by Omar since the client last opened the board (their own actions and requests never count)
      tasks: tasks.filter((t) => !t.isRequest && t.lastActor !== 'client' && t.updatedAt > tasksSeen).length,
    },
  });
}

export async function toFileItem(ctx: Pick<Ctx, 'storage'>, f: FileRec): Promise<FileItem> {
  const url = f.url ?? (await ctx.storage.presignGet(f.key, 900));
  return FileItem.parse({
    id: f.id,
    projectId: f.projectId,
    milestoneKey: f.milestoneKey,
    name: f.name,
    type: f.type,
    size: f.size,
    url,
    thumbUrl: f.type.startsWith('image/') ? url : undefined,
    uploadedBy: f.uploadedBy,
    kind: f.kind,
    version: f.version,
    createdAt: f.createdAt,
  });
}

/** Messages with the other party's read receipt folded in. */
export async function presentMessages(store: Store, projectId: string, rows: MessageRec[]): Promise<Message[]> {
  const reads = new Map((await store.listReads(projectId)).map((r) => [`${r.role}|${r.threadKey}`, r.at]));
  return rows.map((m) => toMessage(m, (reads.get(`${m.author === 'client' ? 'omar' : 'client'}|${m.threadKey}`) ?? '') >= m.createdAt));
}

/* ─────────────── activity, realtime, alerts ─────────────── */

export async function logActivity(
  ctx: Pick<Ctx, 'store' | 'rt'>,
  a: { projectId: string; actor: Actor; type: ActivityType; refId?: string; meta?: Record<string, string> },
): Promise<Activity> {
  const rec = Activity.parse({ id: newId('act'), meta: {}, ...a, createdAt: nowIso() });
  await ctx.store.insertActivity(rec);
  ctx.rt.emit(a.projectId, 'activity:new', rec);
  return rec;
}

/** Internal tasks are never broadcast. */
export function emitTask(ctx: Pick<Ctx, 'rt'>, t: TaskRec) {
  if (t.visibleToClient) ctx.rt.emit(t.projectId, 'task:update', toTask(t));
}

/** Fire-and-forget operator alert (email / Telegram). Never blocks or fails the request. */
export function tell(ctx: Pick<Ctx, 'alert'>, subject: string, text: string) {
  void ctx.alert(subject, text).catch(() => undefined);
}

/* ─────────────── idempotency ─────────────── */

const IDEM_TTL_S = 24 * 3600;
const PENDING_STALE_MS = 60_000;

/**
 * Runs `fn` at most once per `key` and replays its stored result afterwards.
 * A duplicate that arrives while the first is still running gets 409 (the client retries); a crashed attempt
 * (pending > 60 s) is taken over.
 */
export async function withIdem<T>(store: Store, key: string, fn: () => Promise<T>): Promise<T> {
  for (let i = 0; i < 2; i++) {
    if (await store.idemClaim(key, IDEM_TTL_S)) {
      try {
        const v = await fn();
        await store.idemDone(key, v);
        return v;
      } catch (e) {
        await store.idemRelease(key);
        throw e;
      }
    }
    const rec = await store.idemGet(key);
    if (rec?.state === 'done') return rec.value as T;
    if (rec && Date.now() - Date.parse(rec.createdAt) < PENDING_STALE_MS) return fail('conflict', 'request in progress');
    await store.idemRelease(key); // stale or vanished: take over
  }
  return fail('conflict', 'request in progress');
}

/* ─────────────── uploads ─────────────── */

/**
 * Every attachment a client names must be an object WE presigned (key under the right prefix), already uploaded,
 * with the size and type that were signed. One uniform error so keys can't be probed.
 */
export async function verifyFiles(
  ctx: Pick<Ctx, 'storage'>,
  files: ReadonlyArray<{ key: string; size: number; type: string }>,
  scope: 'brief' | { projectId: string },
) {
  const seen = new Set<string>();
  await Promise.all(
    files.map(async (f) => {
      const inScope = scope === 'brief' ? isBriefKey(f.key) : isProjectKey(scope.projectId, f.key);
      if (!inScope || seen.has(f.key)) return fail('invalid', 'file');
      seen.add(f.key);
      const h = await ctx.storage.head(f.key);
      if (!h || h.size !== f.size || h.type !== f.type.toLowerCase()) return fail('invalid', 'file');
    }),
  );
}

export async function makeTicket(ctx: Pick<Ctx, 'storage'>, key: string, req: UploadRequest) {
  const ttl = 300;
  const { url, headers } = await ctx.storage.presignPut(key, req.type, req.size, ttl);
  return UploadTicket.parse({ key, url, headers, expiresAt: new Date(Date.now() + ttl * 1000).toISOString() });
}

/* ─────────────── projects ─────────────── */

export async function createProject(
  store: Store,
  input: { title: string; clientName: string; kind: ProjectKind; locale?: Locale; briefId?: string },
): Promise<ProjectRec> {
  const t = nowIso();
  const locale = input.locale ?? 'en';
  const base: ProjectRec = {
    id: newId('prj'),
    code: '',
    title: input.title,
    clientName: input.clientName,
    kind: input.kind,
    status: 'active',
    milestones: MILESTONE_KEYS.map((key, i) => ({ key, status: i === 0 ? ('current' as const) : ('upcoming' as const) })),
    createdAt: t,
    updatedAt: t,
    rev: 0,
    tokenVersion: 0,
    locale,
    taskSeq: 0,
    briefId: input.briefId,
  };
  for (let i = 0; ; i++) {
    try {
      await store.insertProject({ ...base, code: makeCode(randomInt) });
      break;
    } catch (e) {
      if (!(e instanceof DuplicateError) || i >= 9) throw e; // unique code clash: draw again
    }
  }
  for (const [en, ar, milestoneKey, assignee, priority, labels, visible = true] of TEMPLATES[input.kind]) {
    const n = await store.nextTaskSeq(base.id);
    await store.insertTask({
      id: newId('tsk'),
      key: `VZ-${n}`,
      projectId: base.id,
      milestoneKey,
      title: locale === 'ar' ? ar : en,
      status: 'todo',
      priority,
      labels,
      assignee,
      checklist: [],
      attachments: [],
      isRequest: false,
      order: n,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      visibleToClient: visible,
      lastActor: 'omar',
    });
  }
  return (await store.getProject(base.id))!;
}

/* ─────────────── messages ─────────────── */

/** The thread a message is attached to must exist in THIS project (and a task must be client-visible). */
async function checkThread(ctx: Pick<Ctx, 'store'>, projectId: string, t: ThreadRef | null): Promise<Record<string, string>> {
  if (!t) return {};
  if (t.kind === 'task') {
    const task = await ctx.store.getTask(projectId, t.id);
    return task?.visibleToClient ? { threadKind: t.kind, taskKey: task.key } : fail('not_found');
  }
  const ok =
    t.kind === 'milestone'
      ? (MILESTONE_KEYS as readonly string[]).includes(t.id)
      : t.kind === 'file'
        ? !!(await ctx.store.getFile(projectId, t.id))
        : !!(await ctx.store.getMessage(projectId, t.id));
  return ok ? { threadKind: t.kind } : fail('not_found');
}

/** Used by clients (POST /messages, change-requests) and by Omar (admin). Idempotent per (project, clientMsgId); `created` is false on a replay. */
export async function postMessage(
  ctx: Ctx,
  proj: ProjectRec,
  author: Role,
  input: z.output<typeof SendMessage>,
  opts: { pinned?: boolean; silent?: boolean } = {},
): Promise<{ msg: Message; created: boolean }> {
  const dup = await ctx.store.getMessageByClientMsgId(proj.id, input.clientMsgId);
  if (dup) return { msg: toMessage(dup), created: false };
  const meta = await checkThread(ctx, proj.id, input.threadParent);
  if (input.pin && !(await ctx.store.getFile(proj.id, input.pin.fileId))) fail('invalid', 'pin');
  await verifyFiles(ctx, input.attachments, { projectId: proj.id });

  const key = threadKey(input.threadParent);
  const rec: MessageRec = {
    id: newId('msg'),
    projectId: proj.id,
    threadParent: input.threadParent,
    threadKey: key,
    author,
    authorName: author === 'omar' ? 'Omar' : proj.clientName,
    body: input.body,
    attachments: input.attachments,
    mentions: [...new Set([...parseMentions(input.body), ...input.mentions])],
    reactions: [],
    pin: input.pin,
    resolved: false,
    pinned: opts.pinned ?? false,
    seenByOther: false,
    clientMsgId: input.clientMsgId,
    createdAt: nowIso(),
  };
  try {
    await ctx.store.insertMessage(rec);
  } catch (e) {
    const again = e instanceof DuplicateError ? await ctx.store.getMessageByClientMsgId(proj.id, input.clientMsgId) : null;
    if (again) return { msg: toMessage(again), created: false }; // lost the race to a concurrent retry
    throw e;
  }
  await ctx.store.setRead({ projectId: proj.id, role: author, threadKey: key, at: rec.createdAt }); // sending = having read
  const msg = toMessage(rec);
  ctx.rt.emit(proj.id, 'message:new', msg);
  if (input.threadParent && !opts.silent) {
    await logActivity(ctx, { projectId: proj.id, actor: author, type: 'comment_added', refId: input.threadParent.id, meta });
  }
  return { msg, created: true };
}
