/**
 * Project-scoped routes. Auth model: the Bearer token names ONE project; the hook rejects any other `:id` with 403 and
 * every handler below scopes its queries with `proj(req).id` (the token's project), never with a URL or body id.
 */
import {
  AddFile,
  CreateRequest,
  DEFAULT_PREFS,
  DeviceRegistration,
  ListActivityQuery,
  ListMessagesQuery,
  MILESTONE_KEYS,
  Milestone,
  MilestoneFeedback,
  NotificationPrefs,
  ProjectOverview,
  SendMessage,
  TaskAction,
  THREAD_KINDS,
  canClientReview,
  canClientTick,
  summarize,
  threadKey,
  type Reaction,
  type Role,
} from '@vizo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Ctx } from '../ctx';
import {
  clientTasks,
  emitTask,
  logActivity,
  postMessage,
  presentMessages,
  tell,
  toFileItem,
  toMessage,
  toProject,
  toTask,
  verifyFiles,
  withIdem,
} from '../domain';
import { fail } from '../errors';
import { idemKey, requireProject } from '../guards';
import { TASKS_KEY, type FileRec, type ProjectRec, type TaskRec } from '../store';
import { IdParam, newId, nowIso, parse, randomUUID } from '../util';

const proj = (req: FastifyRequest): ProjectRec => req.project ?? fail('unauthorized');

const TaskParams = z.object({ taskId: IdParam });
const MessageParams = z.object({ mid: IdParam });
const MilestoneParams = z.object({ key: z.enum(MILESTONE_KEYS) });
const graphemes = new Intl.Segmenter();
/** exactly one emoji (a ZWJ family or flag is still one grapheme) */
const ReactBody = z.object({
  emoji: z.string().min(1).max(8).regex(/^[\p{Extended_Pictographic}‍️⃣]+$/u).refine((s) => [...graphemes.segment(s)].length === 1, 'one emoji'),
});
const ResolveBody = z.object({ resolved: z.boolean() });
const ReadBody = z.object({ threadKind: z.enum([...THREAD_KINDS, 'tasks']).optional(), threadId: IdParam.optional() });
const validTime = (s: string) => Number(s.slice(0, 2)) < 24 && Number(s.slice(3, 5)) < 60;
const Prefs = NotificationPrefs.refine((p) => validTime(p.quietHours.from) && validTime(p.quietHours.to), { message: 'invalid quiet hours' });

export function toggleReaction(rs: Reaction[], emoji: string, who: Role): Reaction[] {
  const cur = rs.find((r) => r.emoji === emoji);
  if (!cur) return rs.length >= 12 ? fail('invalid', 'too many reactions') : [...rs, { emoji, by: [who] }];
  const by = cur.by.includes(who) ? cur.by.filter((x) => x !== who) : [...cur.by, who];
  return by.length ? rs.map((r) => (r === cur ? { ...r, by } : r)) : rs.filter((r) => r !== cur);
}

export function projectRoutes(app: FastifyInstance, ctx: Ctx) {
  const { store } = ctx;

  app.post('/v1/devices', async (req, reply) => {
    const p = await requireProject(ctx, req);
    const d = parse(DeviceRegistration, req.body);
    if (d.projectId !== p.id) return fail('forbidden');
    await store.upsertDevice({ token: d.token, projectId: p.id, locale: d.locale, platform: d.platform, createdAt: nowIso() });
    return reply.status(204).send();
  });

  void app.register(
    async (r) => {
      r.addHook('onRequest', async (req) => {
        const p = await requireProject(ctx, req);
        if ((req.params as { id: string }).id !== p.id) fail('forbidden'); // a token can never touch another project
        req.project = p;
      });

      /* ── overview & tasks ── */

      r.get('/overview', async (req) => {
        const p = proj(req);
        const tasks = await clientTasks(store, p.id);
        return ProjectOverview.parse(summarize(await toProject(ctx, p, tasks), tasks.map(toTask)));
      });

      r.get('/tasks', async (req) => (await clientTasks(store, proj(req).id)).map(toTask));

      r.post('/requests', { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req, reply) => {
        const p = proj(req);
        const key = idemKey(req);
        const body = parse(CreateRequest, req.body);
        const task = await withIdem(store, `req:${p.id}:${key}`, async () => {
          const n = await store.nextTaskSeq(p.id);
          const order = Math.max(0, ...(await store.listTasks(p.id)).map((t) => t.order)) + 1;
          const t = nowIso();
          const rec: TaskRec = {
            id: newId('tsk'),
            key: `VZ-${n}`,
            projectId: p.id,
            milestoneKey: p.milestones.find((m) => m.status === 'current')?.key,
            title: body.title,
            description: body.description || undefined,
            status: 'todo',
            priority: 'medium',
            labels: ['revision'],
            assignee: 'omar',
            checklist: [],
            attachments: [],
            isRequest: true,
            requestState: 'pending',
            order,
            createdAt: t,
            updatedAt: t,
            visibleToClient: true,
            lastActor: 'client',
          };
          await store.insertTask(rec);
          await logActivity(ctx, { projectId: p.id, actor: 'client', type: 'request_created', refId: rec.id, meta: { taskKey: rec.key, title: rec.title } });
          emitTask(ctx, rec);
          tell(ctx, `New request ${rec.key} · ${p.title}`, `${p.clientName}: ${rec.title}\n${rec.description ?? ''}`.trim());
          return toTask(rec);
        });
        return reply.status(201).send(task);
      });

      /** Clients may only: approve / request changes while a task is in client_review, and tick their own checklist items. */
      r.post('/tasks/:taskId/actions', async (req) => {
        const p = proj(req);
        const { taskId } = parse(TaskParams, req.params);
        const action = parse(TaskAction, req.body);
        const task = await store.getTask(p.id, taskId);
        if (!task || !task.visibleToClient) return fail('not_found');

        if (action.action === 'toggle_check') {
          const item = task.checklist.find((c) => c.id === action.checklistId) ?? fail('not_found');
          if (!canClientTick(task, item.assignee)) return fail('forbidden');
          const next = await store.updateTask(p.id, task.id, {
            checklist: task.checklist.map((c) => (c.id === item.id ? { ...c, done: action.done } : c)),
            lastActor: 'client',
          });
          if (!next) return fail('not_found');
          emitTask(ctx, next);
          return toTask(next);
        }

        if (!canClientReview(task)) return fail('forbidden');
        const approve = action.action === 'approve';
        // compare-and-set on status: a double tap (or Omar moving the card) can't be applied twice
        const next = await store.updateTask(p.id, task.id, { status: approve ? 'done' : 'in_progress', lastActor: 'client' }, 'client_review');
        if (!next) return fail('forbidden');
        if (!approve && action.action === 'changes') {
          await postMessage(
            ctx,
            p,
            'client',
            { clientMsgId: randomUUID(), body: action.note, threadParent: { kind: 'task', id: task.id }, attachments: [], mentions: ['omar'] },
            { silent: true },
          );
        }
        await logActivity(ctx, {
          projectId: p.id,
          actor: 'client',
          type: approve ? 'task_completed' : 'task_moved',
          refId: task.id,
          meta: approve ? { taskKey: task.key, title: task.title } : { taskKey: task.key, from: 'client_review', to: 'in_progress' },
        });
        emitTask(ctx, next);
        tell(ctx, `${task.key} ${approve ? 'approved' : 'needs changes'} · ${p.title}`, action.action === 'changes' ? action.note : task.title);
        return toTask(next);
      });

      /* ── milestone feedback ── */

      r.post('/milestones/:key/feedback', async (req) => {
        const p = proj(req);
        const { key } = parse(MilestoneParams, req.params);
        const fb = parse(MilestoneFeedback, req.body);
        await verifyFiles(ctx, fb.attachments, { projectId: p.id });
        const idx = p.milestones.findIndex((m) => m.key === key);
        const cur = p.milestones[idx] ?? fail('not_found');
        if (cur.status !== 'current') return fail('conflict', 'milestone is not awaiting feedback');

        let result: Milestone = cur;
        if (fb.type === 'approve') {
          const at = nowIso();
          const milestones: Milestone[] = p.milestones.map((m, i) =>
            i === idx
              ? { ...m, status: 'done', approvedAt: at, ...(fb.rating ? { rating: fb.rating } : {}) }
              : i === idx + 1 && m.status === 'upcoming'
                ? { ...m, status: 'current' }
                : m,
          );
          const saved = await store.updateProject(
            p.id,
            { milestones, ...(idx === milestones.length - 1 ? { status: 'delivered' as const } : {}) },
            p.rev,
          );
          if (!saved) return fail('conflict'); // someone changed the project meanwhile
          result = milestones[idx]!;
        }
        if (fb.note || fb.attachments.length) {
          await postMessage(
            ctx,
            p,
            'client',
            { clientMsgId: randomUUID(), body: fb.note ?? '📎', threadParent: { kind: 'milestone', id: key }, attachments: fb.attachments, mentions: ['omar'] },
            { silent: true },
          );
        }
        await logActivity(ctx, {
          projectId: p.id,
          actor: 'client',
          type: fb.type === 'approve' ? 'milestone_approved' : 'milestone_changes',
          meta: { milestone: key, ...(fb.type === 'approve' && fb.rating ? { rating: String(fb.rating) } : {}) },
        });
        tell(ctx, `Milestone ${key} ${fb.type === 'approve' ? 'approved' : 'needs changes'} · ${p.title}`, [fb.rating && `Rating: ${fb.rating}/5`, fb.note].filter(Boolean).join('\n'));
        return Milestone.parse(result);
      });

      /* ── files ── */

      r.get('/files', async (req) => Promise.all((await store.listFiles(proj(req).id)).map((f) => toFileItem(ctx, f))));

      r.post('/files', { config: { rateLimit: { max: 30, timeWindow: '10 minutes' } } }, async (req, reply) => {
        const p = proj(req);
        const body = parse(AddFile, req.body);
        await verifyFiles(ctx, [body], { projectId: p.id });
        const all = await store.listFiles(p.id);
        const same = all.find((f) => f.key === body.key); // re-posting the same upload (offline retry) is a no-op
        if (same) return reply.status(201).send(await toFileItem(ctx, same));
        const rec: FileRec = {
          id: newId('fil'),
          projectId: p.id,
          key: body.key,
          name: body.name,
          type: body.type,
          size: body.size,
          milestoneKey: body.milestoneKey,
          uploadedBy: 'client',
          kind: 'upload',
          version: 1 + all.filter((f) => f.name === body.name).length,
          createdAt: nowIso(),
        };
        await store.insertFile(rec);
        await logActivity(ctx, { projectId: p.id, actor: 'client', type: 'file_uploaded', refId: rec.id, meta: { fileName: rec.name } });
        tell(ctx, `New file · ${p.title}`, `${p.clientName} uploaded ${rec.name}`);
        return reply.status(201).send(await toFileItem(ctx, rec));
      });

      /* ── messages ── */

      r.get('/messages', async (req) => {
        const p = proj(req);
        const q = parse(ListMessagesQuery, req.query);
        if (!q.threadKind !== !q.threadId) return fail('invalid', 'threadKind and threadId go together');
        const rows = await store.listMessages(p.id, {
          threadKey: q.threadKind ? threadKey({ kind: q.threadKind, id: q.threadId! }) : 'general',
          before: q.before,
          limit: q.limit,
        });
        return presentMessages(store, p.id, rows);
      });

      r.post('/messages', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
        const p = proj(req);
        const { msg, created } = await postMessage(ctx, p, 'client', parse(SendMessage, req.body));
        if (created && msg.mentions.includes('omar')) tell(ctx, `@omar · ${p.title}`, `${p.clientName}: ${msg.body.slice(0, 500)}`);
        return reply.status(201).send(msg);
      });

      r.post('/messages/:mid/reactions', async (req) => {
        const p = proj(req);
        const { mid } = parse(MessageParams, req.params);
        const { emoji } = parse(ReactBody, req.body);
        const m = (await store.getMessage(p.id, mid)) ?? fail('not_found');
        const n = (await store.updateMessage(p.id, mid, { reactions: toggleReaction(m.reactions, emoji, 'client') })) ?? fail('not_found');
        const [msg] = await presentMessages(store, p.id, [n]);
        ctx.rt.emit(p.id, 'message:update', toMessage(n));
        return msg;
      });

      r.post('/messages/:mid/resolve', async (req) => {
        const p = proj(req);
        const { mid } = parse(MessageParams, req.params);
        const { resolved } = parse(ResolveBody, req.body);
        const n = (await store.updateMessage(p.id, mid, { resolved })) ?? fail('not_found');
        const [msg] = await presentMessages(store, p.id, [n]);
        ctx.rt.emit(p.id, 'message:update', toMessage(n));
        return msg;
      });

      /** No body / `{}` = #general. `{threadKind:'tasks'}` = the task board was opened. */
      r.post('/read', async (req, reply) => {
        const p = proj(req);
        const b = parse(ReadBody, req.body ?? {});
        if (!b.threadKind !== !b.threadId && b.threadKind !== 'tasks') return fail('invalid', 'threadKind and threadId go together');
        const key = b.threadKind === 'tasks' ? TASKS_KEY : b.threadKind ? threadKey({ kind: b.threadKind, id: b.threadId! }) : 'general';
        const at = nowIso();
        await store.setRead({ projectId: p.id, role: 'client', threadKey: key, at });
        if (key !== TASKS_KEY) ctx.rt.emit(p.id, 'seen', { threadKey: key, upTo: at });
        return reply.status(204).send();
      });

      /* ── activity, prefs, privacy ── */

      r.get('/activity', async (req) => store.listActivity(proj(req).id, parse(ListActivityQuery, req.query)));

      r.get('/prefs', async (req) => proj(req).prefs ?? DEFAULT_PREFS);

      r.put('/prefs', async (req) => {
        const prefs = parse(Prefs, req.body);
        await store.updateProject(proj(req).id, { prefs });
        return prefs;
      });

      /** Privacy: flags the project for deletion, revokes every token (tokenVersion) and device, drops live sockets. */
      r.delete('/me', async (req, reply) => {
        const p = proj(req);
        await store.updateProject(p.id, { deletionRequestedAt: nowIso(), tokenVersion: p.tokenVersion + 1 });
        await store.deleteDevicesByProject(p.id);
        // ponytail: ACTIVITY_TYPES has no 'deletion_requested'; request_created + meta.kind keeps the audit trail in-enum
        await logActivity(ctx, { projectId: p.id, actor: 'client', type: 'request_created', meta: { kind: 'deletion' } });
        ctx.rt.disconnect(p.id);
        tell(ctx, `Deletion requested · ${p.title}`, `${p.clientName} asked to delete project ${p.code}. Purge it after the retention check.`);
        return reply.status(204).send();
      });
    },
    { prefix: '/v1/projects/:id' },
  );
}
