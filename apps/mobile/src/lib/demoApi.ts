/**
 * In-memory VizoApi used when EXPO_PUBLIC_API_URL is unset (offline demo, store screenshots, QA).
 * Mirrors the server's rules with the shared logic + Zod schemas. Fresh state per app launch.
 * Link the demo project with code BAKE24.
 *
 * State is only ever replaced, never mutated in place → returned objects are safe to hand to React Query.
 */
import {
  AddFile,
  ApiError,
  BriefInput,
  CreateRequest,
  DEMO_CODE,
  DeviceRegistration,
  ListActivityQuery,
  ListMessagesQuery,
  MILESTONE_KEYS,
  MilestoneFeedback,
  NotificationPrefs,
  SendMessage,
  TaskAction,
  UploadRequest,
  canClientReview,
  canClientTick,
  demoData,
  makeRefCode,
  normalizeCode,
  parseMentions,
  percentDone,
  summarize,
  type Activity,
  type BriefReceipt,
  type ErrorCode,
  type FileItem,
  type Locale,
  type Message,
  type Milestone,
  type Task,
  type VizoApi,
} from '@vizo/shared';

const STATUS: Partial<Record<ErrorCode, number>> = { invalid: 400, unauthorized: 401, forbidden: 403, not_found: 404, conflict: 409 };
const fail = (code: ErrorCode): never => {
  throw new ApiError(code, STATUS[code] ?? 0);
};
/** Parse with a server schema; any failure is the server's 400. */
const parse = <T>(schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } }, v: unknown): T => {
  const r = schema.safeParse(v);
  return r.success ? r.data : fail('invalid');
};

const latency = () => (process.env.JEST_WORKER_ID ? 0 : 120 + Math.random() * 180);
const rnd = (n: number) => Math.floor(Math.random() * n);

export function createDemoApi(lang: Locale = 'en', now: Date = new Date()): VizoApi {
  const d = demoData(lang, now);
  let { project, tasks, messages, files, activity } = d;
  let prefs = d.prefs;
  const seeds = { image: d.files.find((f) => f.type.startsWith('image/')), doc: d.files.find((f) => f.type === 'application/pdf') };

  /** strictly increasing ISO timestamps → stable ordering and cursors even when calls land in the same ms */
  let last = 0;
  const stamp = () => new Date((last = Math.max(Date.now(), last + 1))).toISOString();

  const seq = (arr: { id: string }[], prefix: string) =>
    arr.reduce((m, x) => Math.max(m, Number(x.id.slice(prefix.length)) || 0), 0) + 1;
  const receipts = new Map<string, BriefReceipt>();
  const requests = new Map<string, string>(); // idempotency key → task id

  const own = (id: string) => (id === project.id ? undefined : fail('not_found'));
  const touch = () => (project = { ...project, percentDone: percentDone(tasks), updatedAt: stamp() });
  const log = (type: Activity['type'], actor: Activity['actor'], meta: Record<string, string> = {}, refId?: string) => {
    activity = [{ id: `act_${seq(activity, 'act_')}`, projectId: project.id, actor, type, refId, meta, createdAt: stamp() }, ...activity];
  };
  const setTask = (id: string, p: Partial<Task>) => {
    const next = { ...tasks.find((t) => t.id === id)!, ...p, updatedAt: stamp() };
    tasks = tasks.map((t) => (t.id === id ? next : t));
    touch();
    return next;
  };
  const addMessage = (m: Pick<Message, 'body' | 'threadParent'> & Partial<Message>, author: Message['author'] = 'client') => {
    const msg: Message = {
      id: `msg_${seq(messages, 'msg_')}`, projectId: project.id, authorName: author === 'omar' ? 'Vizo team' : project.clientName,
      attachments: [], mentions: [], reactions: [], resolved: false, pinned: false, seenByOther: false,
      clientMsgId: `demo-${Date.now().toString(36)}-${rnd(1e9).toString(36)}`, ...m, author, createdAt: stamp(),
    };
    messages = [...messages, msg];
    return msg;
  };
  const setMessage = (id: string, f: (m: Message) => Message) => {
    const cur = messages.find((m) => m.id === id) ?? fail('not_found');
    const next = f(cur);
    messages = messages.map((m) => (m.id === id ? next : m));
    return next;
  };
  const threadExists = (t: { kind: string; id: string }) =>
    t.kind === 'task' ? tasks.some((x) => x.id === t.id)
    : t.kind === 'file' ? files.some((x) => x.id === t.id)
    : t.kind === 'message' ? messages.some((x) => x.id === t.id)
    : (MILESTONE_KEYS as readonly string[]).includes(t.id);
  const sameThread = (a: Message['threadParent'], kind?: string, id?: string) =>
    kind ? a?.kind === kind && a.id === id : a === null;
  /** newest first; `before` is an exclusive createdAt cursor */
  const page = <T extends { createdAt: string }>(rows: T[], before: string | undefined, limit: number) =>
    [...rows].reverse().sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))
      .filter((r) => !before || r.createdAt < before).slice(0, limit);

  /** every call: simulated latency, then the (synchronous, atomic) body */
  const op = <A extends unknown[], R>(fn: (...a: A) => R) => async (...a: A): Promise<R> => {
    const ms = latency();
    if (ms) await new Promise((r) => setTimeout(r, ms));
    return fn(...a);
  };

  return {
    createBrief: op((input, key): BriefReceipt => {
      const hit = receipts.get(key);
      if (hit) return hit;
      parse(BriefInput, input);
      const r = { refCode: makeRefCode(rnd), createdAt: stamp() };
      receipts.set(key, r);
      return r;
    }),

    presignUpload: op((req, projectId) => {
      const r = parse(UploadRequest, req);
      if (r.purpose === 'project') own(projectId ?? '');
      const safe = r.name.replace(/[^\w.-]/g, '_').slice(-80);
      return { key: `${r.purpose}/${Date.now().toString(36)}${rnd(1e6).toString(36)}-${safe}`, url: 'https://demo.invalid/upload', headers: {}, expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() };
    }),

    linkProject: op((code) => {
      if (normalizeCode(code) !== DEMO_CODE) fail('not_found');
      return { token: `demo.${Date.now().toString(36)}${rnd(1e9).toString(36)}`, project: summarize(project, tasks).project };
    }),

    getOverview: op((id) => (own(id), summarize(project, tasks))),
    listTasks: op((id) => (own(id), tasks)),

    createRequest: op((id, input, key) => {
      own(id);
      const hit = tasks.find((t) => t.id === requests.get(key));
      if (hit) return hit;
      const r = parse(CreateRequest, input);
      const n = seq(tasks, 'tsk_');
      const t: Task = {
        id: `tsk_${n}`, key: `VZ-${n}`, projectId: project.id, title: r.title, description: r.description, status: 'todo',
        priority: 'medium', labels: ['revision'], assignee: 'omar', checklist: [], attachments: [], isRequest: true,
        requestState: 'pending', order: n, createdAt: stamp(), updatedAt: stamp(),
      };
      tasks = [...tasks, t];
      requests.set(key, t.id);
      log('request_created', 'client', { taskKey: t.key, title: t.title }, t.id);
      touch();
      return t;
    }),

    taskAction: op((id, taskId, action) => {
      own(id);
      const a = parse(TaskAction, action);
      const t = tasks.find((x) => x.id === taskId) ?? fail('not_found');
      if (a.action === 'toggle_check') {
        const item = t.checklist.find((c) => c.id === a.checklistId) ?? fail('not_found');
        if (!canClientTick(t, item.assignee)) fail('forbidden');
        return setTask(t.id, { checklist: t.checklist.map((c) => (c.id === item.id ? { ...c, done: a.done } : c)) });
      }
      if (!canClientReview(t)) fail('forbidden');
      if (a.action === 'approve') {
        log('task_completed', 'client', { taskKey: t.key, title: t.title }, t.id);
        return setTask(t.id, { status: 'done' });
      }
      addMessage({ body: a.note, threadParent: { kind: 'task', id: t.id } });
      log('task_moved', 'client', { taskKey: t.key, from: 'client_review', to: 'in_progress' }, t.id);
      return setTask(t.id, { status: 'in_progress' });
    }),

    submitFeedback: op((id, key, fb): Milestone => {
      own(id);
      const f = parse(MilestoneFeedback, fb);
      const i = project.milestones.findIndex((m) => m.key === key);
      const m = project.milestones[i] ?? fail('not_found');
      if (m.status !== 'current') fail('conflict');
      if (f.type === 'changes') {
        addMessage({ body: f.note!, attachments: f.attachments, threadParent: { kind: 'milestone', id: key } });
        log('milestone_changes', 'client', { milestone: key });
        touch();
        return m;
      }
      const done: Milestone = { ...m, status: 'done', approvedAt: stamp(), ...(f.rating ? { rating: f.rating } : {}) };
      const next = project.milestones[i + 1];
      project = {
        ...project,
        status: next ? project.status : 'delivered',
        milestones: project.milestones.map((x, j) => (j === i ? done : j === i + 1 ? { ...x, status: 'current' as const } : x)),
      };
      log('milestone_approved', 'client', { milestone: key, ...(f.rating ? { rating: String(f.rating) } : {}) });
      touch();
      return done;
    }),

    listFiles: op((id) => (own(id), page(files, undefined, files.length))),
    addFile: op((id, file) => {
      own(id);
      const f = parse(AddFile, file);
      const src = f.type.startsWith('image/') ? seeds.image : seeds.doc;
      const item: FileItem = {
        id: `fil_${Date.now().toString(36)}${rnd(1e6).toString(36)}`, projectId: project.id, milestoneKey: f.milestoneKey,
        name: f.name, type: f.type, size: f.size, url: src!.url, thumbUrl: f.type.startsWith('image/') ? src!.thumbUrl : undefined,
        uploadedBy: 'client', kind: 'upload', version: 1, createdAt: stamp(),
      };
      files = [...files, item];
      log('file_uploaded', 'client', { fileName: item.name }, item.id);
      touch();
      return item;
    }),

    listMessages: op((id, q) => {
      own(id);
      const { threadKind, threadId, before, limit } = parse(ListMessagesQuery, q ?? {});
      if (!threadKind !== !threadId) fail('invalid');
      return page(messages.filter((m) => sameThread(m.threadParent, threadKind, threadId)), before, limit);
    }),

    sendMessage: op((id, input) => {
      own(id);
      const m = parse(SendMessage, input);
      const hit = messages.find((x) => x.clientMsgId === m.clientMsgId);
      if (hit) return hit;
      if (m.threadParent && !threadExists(m.threadParent)) fail('not_found');
      if (m.pin && !files.some((f) => f.id === m.pin!.fileId)) fail('not_found');
      const msg = addMessage({
        body: m.body, threadParent: m.threadParent, attachments: m.attachments, pin: m.pin, clientMsgId: m.clientMsgId,
        mentions: [...new Set([...m.mentions, ...parseMentions(m.body)])],
      });
      if (m.threadParent?.kind === 'task') {
        const t = tasks.find((x) => x.id === m.threadParent!.id)!;
        log('comment_added', 'client', { taskKey: t.key }, t.id);
      }
      touch();
      return msg;
    }),

    react: op((id, messageId, emoji) => {
      own(id);
      if (!emoji || emoji.length > 8) fail('invalid');
      return setMessage(messageId, (m) => {
        const cur = m.reactions.find((r) => r.emoji === emoji);
        const mine = cur?.by.includes('client');
        const reactions = !cur
          ? [...m.reactions, { emoji, by: ['client' as const] }]
          : m.reactions
              .map((r) => (r.emoji !== emoji ? r : { ...r, by: mine ? r.by.filter((b) => b !== 'client') : [...r.by, 'client' as const] }))
              .filter((r) => r.by.length);
        return { ...m, reactions };
      });
    }),

    setResolved: op((id, messageId, resolved) => (own(id), setMessage(messageId, (m) => ({ ...m, resolved })))),

    markRead: op((id, scope) => {
      own(id);
      const k = scope?.threadKind;
      project = { ...project, unread: !k ? { chat: 0, tasks: 0 } : k === 'task' ? { ...project.unread, tasks: 0 } : { ...project.unread, chat: 0 } };
    }),

    listActivity: op((id, q) => {
      own(id);
      const { type, before, limit } = parse(ListActivityQuery, q ?? {});
      return page(activity.filter((a) => !type || a.type === type).reverse(), before, limit);
    }),

    getPrefs: op((id) => (own(id), prefs)),
    setPrefs: op((id, p) => (own(id), (prefs = parse(NotificationPrefs, p)))),
    registerDevice: op((input) => own(parse(DeviceRegistration, input).projectId)),
    requestDeletion: op((id) => own(id)),
  };
}
