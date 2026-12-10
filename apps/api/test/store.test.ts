/** One contract suite, run against every Store implementation. The Mongo factory runs only when MONGO_URL is set. */
import { randomUUID } from 'node:crypto';
import type { Activity } from '@vizo/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DuplicateError } from '../src/errors';
import { MemoryStore } from '../src/memory';
import type { BriefRec, FileRec, MessageRec, ProjectRec, PushJob, Store, TaskRec } from '../src/store';

type Factory = { name: string; make: () => Promise<{ store: Store; done: () => Promise<void> }>; skip?: boolean };

const factories: Factory[] = [
  { name: 'MemoryStore', make: async () => ({ store: new MemoryStore(), done: async () => {} }) },
  {
    name: 'MongoStore',
    skip: !process.env.MONGO_URL,
    make: async () => {
      const { MongoStore } = await import('../src/mongo');
      const db = `vizo_test_${randomUUID().slice(0, 8)}`;
      const store = await MongoStore.connect(process.env.MONGO_URL!, db);
      const { MongoClient } = await import('mongodb');
      return {
        store,
        done: async () => {
          const c = new MongoClient(process.env.MONGO_URL!);
          await c.db(db).dropDatabase();
          await c.close();
          await store.close();
        },
      };
    },
  },
];

let seq = 0;
const iso = (offsetMs = 0) => new Date(Date.UTC(2026, 0, 1) + offsetMs).toISOString();
const brief = (o: Partial<BriefRec> = {}): BriefRec => ({
  id: `brf_${++seq}`, refCode: `VZ-AAAA${seq}`, service: 'website', budget: 'unsure', deadline: 'flexible', files: [], locale: 'en',
  status: 'new', createdAt: iso(seq), updatedAt: iso(seq), ...o,
});
const project = (o: Partial<ProjectRec> = {}): ProjectRec => ({
  id: `prj_${++seq}`, code: String(seq).padStart(6, 'C'), title: 'P', clientName: 'C', kind: 'website', status: 'active',
  milestones: [], createdAt: iso(seq), updatedAt: iso(seq), rev: 0, tokenVersion: 0, locale: 'en', taskSeq: 0, ...o,
});
const task = (projectId: string, o: Partial<TaskRec> = {}): TaskRec => ({
  id: `tsk_${++seq}`, key: `VZ-${seq}`, projectId, title: 'T', status: 'todo', priority: 'low', labels: [], assignee: 'omar', checklist: [],
  attachments: [], isRequest: false, order: seq, createdAt: iso(seq), updatedAt: iso(seq), visibleToClient: true, lastActor: 'omar', ...o,
});
const message = (projectId: string, o: Partial<MessageRec> = {}): MessageRec => ({
  id: `msg_${++seq}`, projectId, threadParent: null, threadKey: 'general', author: 'omar', authorName: 'Omar', body: 'hi', attachments: [],
  mentions: [], reactions: [], resolved: false, pinned: false, seenByOther: false, clientMsgId: `cmid-${seq}-${randomUUID()}`, createdAt: iso(seq * 1000), ...o,
});
const file = (projectId: string, o: Partial<FileRec> = {}): FileRec => ({
  id: `fil_${++seq}`, projectId, key: `projects/${projectId}/x/${seq}.png`, name: 'a.png', type: 'image/png', size: 10, uploadedBy: 'omar',
  kind: 'deliverable', version: 1, createdAt: iso(seq), ...o,
});
const act = (projectId: string, o: Partial<Activity> = {}): Activity => ({
  id: `act_${++seq}`, projectId, actor: 'omar', type: 'task_moved', meta: {}, createdAt: iso(seq), ...o,
});

describe.each(factories)('$name', ({ make, skip }) => {
  let store: Store;
  let done: () => Promise<void>;
  beforeAll(async () => {
    if (skip) return;
    ({ store, done } = await make());
  });
  afterAll(async () => {
    if (!skip) await done();
  });
  const t = skip ? it.skip : it;

  t('briefs: unique refCode, filters, newest first, patch with unset', async () => {
    const a = brief();
    await store.insertBrief(a);
    await expect(store.insertBrief(brief({ refCode: a.refCode }))).rejects.toBeInstanceOf(DuplicateError);
    const b = brief({ status: 'won', createdAt: iso(10_000_000) });
    await store.insertBrief(b);
    expect((await store.listBriefs({ limit: 50 }))[0]!.id).toBe(b.id);
    expect((await store.listBriefs({ status: 'won', limit: 50 })).map((x) => x.id)).toEqual([b.id]);
    expect((await store.listBriefs({ before: b.createdAt, limit: 50 })).some((x) => x.id === b.id)).toBe(false);
    expect((await store.updateBrief(a.id, { status: 'contacted', note: 'call' }))!.note).toBe('call');
    expect((await store.updateBrief(a.id, { note: undefined }))!.note).toBeUndefined();
    expect(await store.updateBrief('nope', { status: 'lost' })).toBeNull();
  });

  t('idempotency: claim is exclusive, done replays, release frees', async () => {
    const k = `k-${randomUUID()}`;
    expect(await store.idemClaim(k, 60)).toBe(true);
    expect(await store.idemClaim(k, 60)).toBe(false);
    expect((await store.idemGet(k))!.state).toBe('pending');
    await store.idemDone(k, { a: 1 });
    expect(await store.idemGet(k)).toMatchObject({ state: 'done', value: { a: 1 } });
    await store.idemRelease(k);
    expect(await store.idemGet(k)).toBeNull();
    expect(await store.idemClaim(k, 60)).toBe(true);
    const racers = await Promise.all(Array.from({ length: 8 }, () => store.idemClaim(`race-${k}`, 60)));
    expect(racers.filter(Boolean)).toHaveLength(1);
  });

  t('projects: unique code, lookup, rev bump, optimistic ifRev, unset', async () => {
    const p = project();
    await store.insertProject(p);
    await expect(store.insertProject(project({ code: p.code }))).rejects.toBeInstanceOf(DuplicateError);
    expect((await store.getProjectByCode(p.code))!.id).toBe(p.id);
    expect(await store.getProjectByCode('ZZZZZZ')).toBeNull();
    const u1 = (await store.updateProject(p.id, { title: 'New', deletionRequestedAt: iso(1) }, 0))!;
    expect(u1).toMatchObject({ title: 'New', rev: 1 });
    expect(await store.updateProject(p.id, { title: 'Stale' }, 0)).toBeNull();
    expect((await store.updateProject(p.id, { deletionRequestedAt: undefined }))!.deletionRequestedAt).toBeUndefined();
    expect((await store.listProjects()).some((x) => x.id === p.id)).toBe(true);
    expect(await store.getProject('nope')).toBeNull();
  });

  t('nextTaskSeq is atomic', async () => {
    const p = project();
    await store.insertProject(p);
    const nums = await Promise.all(Array.from({ length: 10 }, () => store.nextTaskSeq(p.id)));
    expect([...nums].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  t('tasks: scoped to project, ordered, compare-and-set on status', async () => {
    const [a, b] = [project(), project()];
    await store.insertProject(a);
    await store.insertProject(b);
    const t2 = task(a.id, { order: 2 });
    const t1 = task(a.id, { order: 1, status: 'client_review' });
    const other = task(b.id);
    for (const x of [t2, t1, other]) await store.insertTask(x);
    expect((await store.listTasks(a.id)).map((x) => x.id)).toEqual([t1.id, t2.id]);
    expect(await store.getTask(a.id, other.id)).toBeNull(); // IDOR: wrong project => not found
    expect(await store.updateTask(a.id, other.id, { title: 'x' })).toBeNull();
    expect(await store.deleteTask(a.id, other.id)).toBe(false);
    expect((await store.getTask(b.id, other.id))!.title).toBe('T');
    expect((await store.updateTask(a.id, t1.id, { status: 'done' }, 'client_review'))!.status).toBe('done');
    expect(await store.updateTask(a.id, t1.id, { status: 'in_progress' }, 'client_review')).toBeNull(); // already moved
    expect((await store.updateTask(a.id, t2.id, { blockedReason: 'x' }))!.blockedReason).toBe('x');
    expect((await store.updateTask(a.id, t2.id, { blockedReason: undefined }))!.blockedReason).toBeUndefined();
    expect(await store.deleteTask(a.id, t2.id)).toBe(true);
  });

  t('messages: unique clientMsgId per project, newest-first paging, thread filter, scoped update', async () => {
    const [a, b] = [project(), project()];
    await store.insertProject(a);
    await store.insertProject(b);
    const rows = Array.from({ length: 7 }, (_, i) => message(a.id, { createdAt: iso(1000 * (i + 1)) }));
    for (const m of rows) await store.insertMessage(m);
    const thread = message(a.id, { threadKey: 'task:tsk_1', threadParent: { kind: 'task', id: 'tsk_1' } });
    await store.insertMessage(thread);
    await expect(store.insertMessage(message(a.id, { clientMsgId: rows[0]!.clientMsgId }))).rejects.toBeInstanceOf(DuplicateError);
    await store.insertMessage(message(b.id, { clientMsgId: rows[0]!.clientMsgId })); // same id, other project: fine
    expect((await store.getMessageByClientMsgId(a.id, rows[0]!.clientMsgId))!.id).toBe(rows[0]!.id);

    const p1 = await store.listMessages(a.id, { threadKey: 'general', limit: 3 });
    expect(p1.map((m) => m.id)).toEqual([rows[6]!.id, rows[5]!.id, rows[4]!.id]);
    const p2 = await store.listMessages(a.id, { threadKey: 'general', limit: 3, before: p1[2]!.createdAt });
    expect(p2.map((m) => m.id)).toEqual([rows[3]!.id, rows[2]!.id, rows[1]!.id]);
    expect((await store.listMessages(a.id, { threadKey: 'task:tsk_1', limit: 10 })).map((m) => m.id)).toEqual([thread.id]);
    expect(await store.listMessages(b.id, { threadKey: 'task:tsk_1', limit: 10 })).toEqual([]);

    expect(await store.updateMessage(b.id, rows[0]!.id, { resolved: true })).toBeNull(); // IDOR
    expect((await store.updateMessage(a.id, rows[0]!.id, { resolved: true, reactions: [{ emoji: '👍', by: ['client'] }] }))).toMatchObject({ resolved: true, reactions: [{ emoji: '👍', by: ['client'] }] });
    expect(await store.getMessage(b.id, rows[0]!.id)).toBeNull();
  });

  t('unread counts and monotonic read markers', async () => {
    const p = project();
    await store.insertProject(p);
    await store.insertMessage(message(p.id, { author: 'omar', createdAt: iso(1000) }));
    await store.insertMessage(message(p.id, { author: 'omar', createdAt: iso(2000) }));
    await store.insertMessage(message(p.id, { author: 'client', createdAt: iso(3000) }));
    await store.insertMessage(message(p.id, { author: 'omar', createdAt: iso(4000), threadKey: 'task:x', threadParent: { kind: 'task', id: 'x' } }));
    expect(await store.countUnread(p.id, 'client')).toBe(3);
    expect(await store.countUnread(p.id, 'omar')).toBe(1);
    await store.setRead({ projectId: p.id, role: 'client', threadKey: 'general', at: iso(2000) });
    expect(await store.countUnread(p.id, 'client')).toBe(1); // thread message only
    await store.setRead({ projectId: p.id, role: 'client', threadKey: 'general', at: iso(1) }); // older never wins
    expect((await store.listReads(p.id)).find((r) => r.threadKey === 'general')!.at).toBe(iso(2000));
    await store.setRead({ projectId: p.id, role: 'client', threadKey: 'task:x', at: iso(5000) });
    expect(await store.countUnread(p.id, 'client')).toBe(0);
  });

  t('files and activity: scoped, newest first, type filter, paging, since', async () => {
    const [a, b] = [project(), project()];
    await store.insertProject(a);
    await store.insertProject(b);
    const f1 = file(a.id, { createdAt: iso(1) });
    const f2 = file(a.id, { createdAt: iso(2) });
    await store.insertFile(f1);
    await store.insertFile(f2);
    await store.insertFile(file(b.id));
    expect((await store.listFiles(a.id)).map((f) => f.id)).toEqual([f2.id, f1.id]);
    expect(await store.getFile(b.id, f1.id)).toBeNull();

    const acts = [act(a.id, { createdAt: iso(100) }), act(a.id, { type: 'file_uploaded', createdAt: iso(200) }), act(a.id, { createdAt: iso(300) }), act(b.id, { createdAt: iso(400) })];
    for (const x of acts) await store.insertActivity(x);
    expect((await store.listActivity(a.id, { limit: 2 })).map((x) => x.id)).toEqual([acts[2]!.id, acts[1]!.id]);
    expect((await store.listActivity(a.id, { type: 'file_uploaded', limit: 10 })).map((x) => x.id)).toEqual([acts[1]!.id]);
    expect((await store.listActivity(a.id, { before: iso(300), limit: 10 })).map((x) => x.id)).toEqual([acts[1]!.id, acts[0]!.id]);
    expect((await store.listActivitySince(iso(300))).map((x) => x.id).sort()).toEqual([acts[2]!.id, acts[3]!.id].sort());
  });

  t('devices: upsert, cap, delete by token / project', async () => {
    const [a, b] = [project(), project()];
    await store.insertProject(a);
    await store.insertProject(b);
    const dev = (projectId: string, token: string, at: number) => ({ token, projectId, locale: 'en' as const, platform: 'android' as const, createdAt: iso(at) });
    await store.upsertDevice(dev(a.id, 'tok-aaaaaaaaaa', 1));
    await store.upsertDevice(dev(a.id, 'tok-aaaaaaaaaa', 2)); // same token again: still one row
    await store.upsertDevice(dev(b.id, 'tok-bbbbbbbbbb', 1));
    expect(await store.listDevices(a.id)).toHaveLength(1);
    for (let i = 0; i < 14; i++) await store.upsertDevice(dev(a.id, `tok-extra-${i}-xxxx`, 10 + i));
    expect((await store.listDevices(a.id)).length).toBe(10); // MAX_DEVICES, oldest dropped
    await store.deleteDevicesByToken(['tok-bbbbbbbbbb']);
    expect(await store.listDevices(b.id)).toEqual([]);
    await store.deleteDevicesByProject(a.id);
    expect(await store.listDevices(a.id)).toEqual([]);
  });

  t('push queue: only due jobs, ordered, deletable', async () => {
    const job = (id: string, sendAfter: string): PushJob => ({ id, projectId: 'p', kind: 'manual', important: true, link: '/x', vars: {}, sendAfter, createdAt: iso(0) });
    const ids = [`psh_${randomUUID()}`, `psh_${randomUUID()}`, `psh_${randomUUID()}`];
    await store.enqueuePush(job(ids[0]!, iso(2000)));
    await store.enqueuePush(job(ids[1]!, iso(1000)));
    await store.enqueuePush(job(ids[2]!, iso(9_000_000_000)));
    const due = (await store.duePushes(iso(3000), 10)).filter((j) => ids.includes(j.id));
    expect(due.map((j) => j.id)).toEqual([ids[1], ids[0]]);
    await store.deletePushes(ids);
    expect((await store.duePushes(iso(9_999_999_999), 100)).filter((j) => ids.includes(j.id))).toEqual([]);
    await store.ping();
  });
});
