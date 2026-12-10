/**
 * Omar's admin API. Separate JWT audience (vizo-admin) so a client/project token can never reach it.
 * Everything under /v1/admin except /login needs `Authorization: Bearer <admin token>`.
 */
import {
  AddFile,
  LIMITS,
  ListMessagesQuery,
  Locale,
  MILESTONE_KEYS,
  Milestone,
  PRIORITIES,
  PROJECT_KINDS,
  Role,
  SendMessage,
  TASK_LABELS,
  TASK_STATUSES,
  THREAD_KINDS,
  UploadRequest,
  threadKey,
  type TaskStatus,
} from '@vizo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { verifyPassword, verifyTotp } from '../auth';
import type { Ctx } from '../ctx';
import {
  createProject,
  emitTask,
  logActivity,
  makeTicket,
  postMessage,
  presentMessages,
  toFileItem,
  toProject,
  toTask,
  verifyFiles,
} from '../domain';
import { fail } from '../errors';
import { requireAdmin } from '../guards';
import type { PushEvent } from '../notify';
import { BRIEF_STATUSES, type FileRec, type ProjectRec, type TaskRec } from '../store';
import { IdParam, newId, nowIso, parse, randomUUID, safeName } from '../util';

const LoginBody = z.object({ password: z.string().min(1).max(256), totp: z.string().min(1).max(16) });
const BriefQuery = z.object({
  status: z.enum(BRIEF_STATUSES).optional(),
  before: z.iso.datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
const BriefPatch = z.object({ status: z.enum(BRIEF_STATUSES).optional(), note: z.string().max(2000).nullable().optional() });
const ProjectCreate = z.object({
  title: z.string().trim().min(1).max(LIMITS.title),
  clientName: z.string().trim().min(1).max(LIMITS.name),
  kind: z.enum(PROJECT_KINDS),
  locale: Locale.default('en'),
  briefId: IdParam.optional(),
});
const ProjectPatch = z.object({
  title: z.string().trim().min(1).max(LIMITS.title).optional(),
  clientName: z.string().trim().min(1).max(LIMITS.name).optional(),
  status: z.enum(['active', 'paused', 'delivered']).optional(),
});
const MilestonePatch = z.object({
  status: z.enum(['done', 'current', 'upcoming']).optional(),
  dueDate: z.iso.datetime().nullable().optional(),
});
const TaskFields = z.object({
  title: z.string().trim().min(1).max(LIMITS.title),
  description: z.string().trim().max(LIMITS.details).nullable(),
  priority: z.enum(PRIORITIES),
  labels: z.array(z.enum(TASK_LABELS)).max(5),
  assignee: Role,
  dueDate: z.iso.datetime().nullable(),
  milestoneKey: z.enum(MILESTONE_KEYS).nullable(),
  checklist: z
    .array(z.object({ id: IdParam.optional(), text: z.string().trim().min(1).max(200), done: z.boolean().default(false), assignee: Role.default('omar') }))
    .max(30),
  blockedReason: z.string().trim().min(1).max(200).nullable(),
  visibleToClient: z.boolean(),
  requestState: z.enum(['pending', 'accepted', 'declined']),
  declineReason: z.string().trim().min(1).max(LIMITS.note).nullable(),
});
const TaskUpdate = TaskFields.partial();
const TaskCreate = TaskFields.partial().extend({ title: TaskFields.shape.title, status: z.enum(TASK_STATUSES).optional() });
const MoveBody = z.object({ status: z.enum(TASK_STATUSES), order: z.number().finite().optional() });
const ReorderBody = z.object({ ids: z.array(IdParam).min(1).max(300) });
const AdminSend = SendMessage.extend({ pinned: z.boolean().optional() });
const ReadBody = z.object({ threadKind: z.enum(THREAD_KINDS).optional(), threadId: IdParam.optional() });
const NotifyBody = z.object({ text: z.string().trim().min(1).max(120), link: z.enum(['tasks', 'chat', 'files']).default('tasks') });

const adminTask = (t: TaskRec) => ({ ...toTask(t), visibleToClient: t.visibleToClient });

/** zod output (null = clear) -> store patch (undefined = unset), checklist ids filled in. */
function taskPatch(b: z.output<typeof TaskUpdate>): Partial<Omit<TaskRec, 'id' | 'projectId'>> {
  const p: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(b)) if (v !== undefined) p[k] = v === null ? undefined : v;
  if (b.checklist) p.checklist = b.checklist.map((c) => ({ ...c, id: c.id ?? newId('chk') }));
  return p as Partial<Omit<TaskRec, 'id' | 'projectId'>>;
}

export function adminRoutes(app: FastifyInstance, ctx: Ctx) {
  const { store, env } = ctx;

  /** Password (scrypt) + TOTP, both always checked, one generic error, 5 tries / 15 min / IP. */
  app.post('/v1/admin/login', { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } }, async (req) => {
    const { password, totp } = parse(LoginBody, req.body);
    const pwOk = await verifyPassword(password, env.ADMIN_PASSWORD_HASH);
    const totpOk = await verifyTotp(env.ADMIN_TOTP_SECRET, totp, ctx.totpUsed, pwOk); // a code is only burned by a correct password
    if (!(pwOk && totpOk)) return fail('unauthorized', 'invalid credentials');
    return ctx.auth.signAdmin();
  });

  void app.register(
    async (r) => {
      r.addHook('onRequest', async (req) => requireAdmin(ctx, req));

      const load = async (req: FastifyRequest): Promise<ProjectRec> =>
        (await store.getProject(parse(IdParam, (req.params as { id: string }).id))) ?? fail('not_found');
      const loadTask = async (p: ProjectRec, req: FastifyRequest) =>
        (await store.getTask(p.id, parse(IdParam, (req.params as { taskId: string }).taskId))) ?? fail('not_found');
      const adminProject = async (p: ProjectRec) => ({ ...(await toProject(ctx, p)), deletionRequestedAt: p.deletionRequestedAt });
      const push = (p: ProjectRec, e: PushEvent) => ctx.notifier.notify(p.id, e);
      const taskLink = (p: ProjectRec, t: TaskRec) => `/project/${p.id}/task/${t.id}`;

      /* ── briefs ── */

      r.get('/briefs', async (req) => store.listBriefs(parse(BriefQuery, req.query)));

      r.patch('/briefs/:id', async (req) => {
        const id = parse(IdParam, (req.params as { id: string }).id);
        const b = parse(BriefPatch, req.body);
        const patch: { status?: (typeof BRIEF_STATUSES)[number]; note?: string } = {};
        if (b.status) patch.status = b.status;
        if (b.note !== undefined) patch.note = b.note ?? undefined;
        return (await store.updateBrief(id, patch)) ?? fail('not_found');
      });

      /* ── projects ── */

      r.post('/projects', async (req, reply) => {
        const b = parse(ProjectCreate, req.body);
        const p = await createProject(store, b);
        if (b.briefId) await store.updateBrief(b.briefId, { status: 'won' });
        return reply.status(201).send(await adminProject(p));
      });

      r.get('/projects', async () => Promise.all((await store.listProjects()).map(adminProject)));

      r.get('/projects/:id', async (req) => {
        const p = await load(req);
        return {
          project: await adminProject(p),
          tasks: (await store.listTasks(p.id)).map(adminTask),
          files: await Promise.all((await store.listFiles(p.id)).map((f) => toFileItem(ctx, f))),
        };
      });

      r.patch('/projects/:id', async (req) => {
        const p = await load(req);
        const saved = await store.updateProject(p.id, parse(ProjectPatch, req.body), p.rev);
        return adminProject(saved ?? fail('conflict'));
      });

      r.patch('/projects/:id/milestones/:key', async (req) => {
        const p = await load(req);
        const { key } = parse(z.object({ key: z.enum(MILESTONE_KEYS) }), req.params);
        const b = parse(MilestonePatch, req.body);
        const milestones: Milestone[] = p.milestones.map((m) => {
          if (m.key !== key) return b.status === 'current' && m.status === 'current' ? { ...m, status: 'upcoming' } : m; // only one "current"
          const n: Milestone = { ...m, ...(b.status ? { status: b.status } : {}) };
          if (b.dueDate !== undefined) n.dueDate = b.dueDate ?? undefined;
          if (n.status !== 'done') {
            delete n.approvedAt;
            delete n.rating;
          }
          return n;
        });
        const last = milestones[milestones.length - 1]!.status === 'done';
        const status = last ? 'delivered' : p.status === 'delivered' ? 'active' : p.status;
        if (!(await store.updateProject(p.id, { milestones, status }, p.rev))) return fail('conflict');
        return Milestone.parse(milestones.find((m) => m.key === key));
      });

      /* ── tasks ── */

      r.post('/projects/:id/tasks', async (req, reply) => {
        const p = await load(req);
        const b = parse(TaskCreate, req.body);
        const n = await store.nextTaskSeq(p.id);
        const order = Math.max(0, ...(await store.listTasks(p.id)).map((t) => t.order)) + 1;
        const t = nowIso();
        const rec: TaskRec = {
          id: newId('tsk'),
          key: `VZ-${n}`,
          projectId: p.id,
          milestoneKey: b.milestoneKey ?? undefined,
          title: b.title,
          description: b.description ?? undefined,
          status: b.status ?? 'todo',
          priority: b.priority ?? 'medium',
          labels: b.labels ?? [],
          assignee: b.assignee ?? 'omar',
          dueDate: b.dueDate ?? undefined,
          checklist: (b.checklist ?? []).map((c) => ({ ...c, id: c.id ?? newId('chk') })),
          attachments: [],
          blockedReason: b.blockedReason ?? undefined,
          isRequest: false,
          order,
          createdAt: t,
          updatedAt: t,
          visibleToClient: b.visibleToClient ?? true,
          lastActor: 'omar',
        };
        await store.insertTask(rec);
        emitTask(ctx, rec);
        if (rec.visibleToClient && rec.assignee === 'client') {
          await push(p, { kind: 'task_assigned', important: true, link: taskLink(p, rec), vars: { taskKey: rec.key, title: rec.title } });
        }
        return reply.status(201).send(adminTask(rec));
      });

      r.patch('/projects/:id/tasks/:taskId', async (req) => {
        const p = await load(req);
        const prev = await loadTask(p, req);
        const b = parse(TaskUpdate, req.body);
        if (b.requestState === 'declined' && !(b.declineReason || prev.declineReason)) return fail('invalid', 'declineReason is required when declining');
        const next = (await store.updateTask(p.id, prev.id, { ...taskPatch(b), lastActor: 'omar' })) ?? fail('not_found');
        emitTask(ctx, next);
        if (next.visibleToClient) {
          if (prev.isRequest && b.requestState && b.requestState !== prev.requestState) {
            await logActivity(ctx, {
              projectId: p.id,
              actor: 'omar',
              type: 'request_triaged',
              refId: next.id,
              meta: { taskKey: next.key, state: b.requestState, ...(next.declineReason ? { reason: next.declineReason } : {}) },
            });
            await push(p, { kind: 'request', important: true, link: taskLink(p, next), vars: { taskKey: next.key, state: b.requestState } });
          }
          if (next.assignee === 'client' && prev.assignee !== 'client' && next.status !== 'done') {
            await push(p, { kind: 'task_assigned', important: true, link: taskLink(p, next), vars: { taskKey: next.key, title: next.title } });
          }
        }
        return adminTask(next);
      });

      r.delete('/projects/:id/tasks/:taskId', async (req, reply) => {
        const p = await load(req);
        const t = await loadTask(p, req);
        await store.deleteTask(p.id, t.id);
        return reply.status(204).send();
      });

      r.post('/projects/:id/tasks/:taskId/move', async (req) => {
        const p = await load(req);
        const prev = await loadTask(p, req);
        const b = parse(MoveBody, req.body);
        const next =
          (await store.updateTask(p.id, prev.id, { status: b.status, ...(b.order !== undefined ? { order: b.order } : {}), lastActor: 'omar' })) ?? fail('not_found');
        if (next.visibleToClient && next.status !== prev.status) {
          const to: TaskStatus = next.status;
          await logActivity(ctx, {
            projectId: p.id,
            actor: 'omar',
            type: to === 'done' ? 'task_completed' : 'task_moved',
            refId: next.id,
            meta: to === 'done' ? { taskKey: next.key, title: next.title } : { taskKey: next.key, from: prev.status, to },
          });
          await push(p, {
            kind: to === 'client_review' ? 'task_review' : 'task_update',
            important: to === 'client_review',
            link: taskLink(p, next),
            vars: { taskKey: next.key, title: next.title, status: to },
          });
        }
        emitTask(ctx, next);
        return adminTask(next);
      });

      /** `ids` = the new top-to-bottom order of (some of) the project's tasks. Reordering is not a "change" for unread badges. */
      r.post('/projects/:id/tasks/reorder', async (req, reply) => {
        const p = await load(req);
        const { ids } = parse(ReorderBody, req.body);
        const byId = new Map((await store.listTasks(p.id)).map((t) => [t.id, t]));
        if (ids.some((id) => !byId.has(id)) || new Set(ids).size !== ids.length) return fail('invalid', 'unknown or duplicate task id');
        for (const [i, id] of ids.entries()) {
          const t = byId.get(id)!;
          if (t.order === i + 1) continue;
          const n = await store.updateTask(p.id, id, { order: i + 1, updatedAt: t.updatedAt });
          if (n) emitTask(ctx, n);
        }
        return reply.status(204).send();
      });

      /* ── messages (as Omar) ── */

      r.get('/projects/:id/messages', async (req) => {
        const p = await load(req);
        const q = parse(ListMessagesQuery, req.query);
        if (!q.threadKind !== !q.threadId) return fail('invalid', 'threadKind and threadId go together');
        const rows = await store.listMessages(p.id, {
          threadKey: q.threadKind ? threadKey({ kind: q.threadKind, id: q.threadId! }) : 'general',
          before: q.before,
          limit: q.limit,
        });
        return presentMessages(store, p.id, rows);
      });

      r.post('/projects/:id/messages', async (req, reply) => {
        const p = await load(req);
        const { pinned, ...input } = parse(AdminSend, req.body);
        const { msg, created } = await postMessage(ctx, p, 'omar', input, { pinned });
        if (created) {
          const t = msg.threadParent;
          const clientInThread = t ? (await store.listMessages(p.id, { threadKey: threadKey(t), limit: 100 })).some((m) => m.author === 'client') : false;
          await push(p, {
            kind: 'message',
            important: msg.mentions.includes('client') || clientInThread,
            link: t ? (t.kind === 'task' ? `/project/${p.id}/task/${t.id}` : `/project/${p.id}/thread/${t.kind}/${t.id}`) : `/project/${p.id}/chat`,
            vars: { text: msg.body },
          });
        }
        return reply.status(201).send(msg);
      });

      /** Omar opened a thread: drives the client's "seen" receipts. */
      r.post('/projects/:id/read', async (req, reply) => {
        const p = await load(req);
        const b = parse(ReadBody, req.body ?? {});
        if (!b.threadKind !== !b.threadId) return fail('invalid', 'threadKind and threadId go together');
        const key = b.threadKind ? threadKey({ kind: b.threadKind, id: b.threadId! }) : 'general';
        const at = nowIso();
        await store.setRead({ projectId: p.id, role: 'omar', threadKey: key, at });
        ctx.rt.emit(p.id, 'seen', { threadKey: key, upTo: at });
        return reply.status(204).send();
      });

      /* ── files ── */

      r.post('/projects/:id/uploads/presign', async (req) => {
        const p = await load(req);
        const body = parse(UploadRequest, req.body);
        return makeTicket(ctx, `projects/${p.id}/${randomUUID()}/${safeName(body.name)}`, body);
      });

      /** Registers a deliverable Omar already uploaded with a ticket from the presign route above. */
      r.post('/projects/:id/files', async (req, reply) => {
        const p = await load(req);
        const body = parse(AddFile, req.body);
        await verifyFiles(ctx, [body], { projectId: p.id });
        const all = await store.listFiles(p.id);
        const same = all.find((f) => f.key === body.key);
        if (same) return reply.status(201).send(await toFileItem(ctx, same));
        const rec: FileRec = {
          id: newId('fil'),
          projectId: p.id,
          key: body.key,
          name: body.name,
          type: body.type,
          size: body.size,
          milestoneKey: body.milestoneKey,
          uploadedBy: 'omar',
          kind: 'deliverable',
          version: 1 + all.filter((f) => f.name === body.name).length,
          createdAt: nowIso(),
        };
        await store.insertFile(rec);
        await logActivity(ctx, { projectId: p.id, actor: 'omar', type: 'file_uploaded', refId: rec.id, meta: { fileName: rec.name } });
        await push(p, { kind: 'file', important: false, link: `/project/${p.id}/file/${rec.id}`, vars: { name: rec.name } });
        return reply.status(201).send(await toFileItem(ctx, rec));
      });

      /* ── manual nudge ── */

      r.post('/projects/:id/notify', async (req) => {
        const p = await load(req);
        const b = parse(NotifyBody, req.body);
        return push(p, { kind: 'manual', important: true, link: `/project/${p.id}/${b.link}`, vars: { text: b.text } });
      });
    },
    { prefix: '/v1/admin' },
  );
}
