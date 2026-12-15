import type { Activity, Role } from '@vizo/shared';
import { MongoClient, type Collection, type Db, type Document } from 'mongodb';
import { DuplicateError } from './errors';
import { nowIso } from './util';
import {
  MAX_DEVICES,
  TASKS_KEY,
  type BriefRec,
  type DeviceRec,
  type FileRec,
  type IdemRec,
  type MessageRec,
  type ProjectRec,
  type PushJob,
  type ReadRec,
  type Store,
  type TaskRec,
} from './store';

/* Documents are stored as `{ _id: <our id>, ...record }`; `_id` is stripped on the way out. */
const out = <T>(d: Document | null): T | null => {
  if (!d) return null;
  const { _id, ...rest } = d;
  void _id;
  return rest as T;
};
const outs = <T>(ds: Document[]): T[] => ds.map((d) => out<T>(d) as T);
const isDup = (e: unknown) => typeof e === 'object' && e !== null && (e as { code?: number }).code === 11000;
/** The same strictly increasing clock as read markers (`setRead`), so an update made after a read always sorts after it. */
const now = nowIso;

/** `undefined` => `$unset`, everything else => `$set` (+ optional `$inc`). */
function upd(patch: object, inc?: Record<string, number>): Document {
  const $set: Document = {};
  const $unset: Document = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) $unset[k] = '';
    else $set[k] = v;
  }
  const u: Document = {};
  if (Object.keys($set).length) u.$set = $set;
  if (Object.keys($unset).length) u.$unset = $unset;
  if (inc) u.$inc = inc;
  return u;
}

export class MongoStore implements Store {
  private constructor(
    private client: MongoClient,
    private db: Db,
  ) {}

  static async connect(url: string, dbName: string): Promise<MongoStore> {
    const client = new MongoClient(url, { ignoreUndefined: true, serverSelectionTimeoutMS: 8000 });
    await client.connect();
    const s = new MongoStore(client, client.db(dbName));
    await s.ensureIndexes();
    return s;
  }

  private col(name: string): Collection<Document> {
    return this.db.collection(name);
  }

  private async insert(name: string, id: string, rec: object) {
    try {
      await this.col(name).insertOne({ _id: id as never, ...rec });
    } catch (e) {
      throw isDup(e) ? new DuplicateError(name) : e;
    }
  }

  async ensureIndexes() {
    await Promise.all([
      this.col('projects').createIndex({ code: 1 }, { unique: true }),
      this.col('briefs').createIndex({ refCode: 1 }, { unique: true }),
      this.col('briefs').createIndex({ createdAt: -1 }),
      this.col('tasks').createIndex({ projectId: 1, status: 1, order: 1 }),
      this.col('messages').createIndex({ projectId: 1, threadKey: 1, createdAt: 1 }),
      this.col('messages').createIndex({ projectId: 1, clientMsgId: 1 }, { unique: true }),
      this.col('activity').createIndex({ projectId: 1, createdAt: 1 }),
      this.col('activity').createIndex({ createdAt: 1 }),
      this.col('files').createIndex({ projectId: 1, createdAt: -1 }),
      this.col('devices').createIndex({ projectId: 1 }),
      this.col('devices').createIndex({ token: 1 }),
      this.col('reads').createIndex({ projectId: 1 }),
      this.col('pushes').createIndex({ sendAfter: 1 }),
      // idempotency keys + job locks expire on their own (Mongo's TTL monitor runs about once a minute)
      this.col('idem').createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 }),
    ]);
  }

  /* briefs */
  insertBrief(b: BriefRec) {
    return this.insert('briefs', b.id, b);
  }
  async getBrief(id: string) {
    return out<BriefRec>(await this.col('briefs').findOne({ _id: id as never }));
  }
  async listBriefs(q: { status?: BriefRec['status']; before?: string; limit: number }) {
    const f: Document = {};
    if (q.status) f.status = q.status;
    if (q.before) f.createdAt = { $lt: q.before };
    return outs<BriefRec>(await this.col('briefs').find(f).sort({ createdAt: -1 }).limit(q.limit).toArray());
  }
  async updateBrief(id: string, patch: Partial<Pick<BriefRec, 'status' | 'note'>>) {
    return out<BriefRec>(
      await this.col('briefs').findOneAndUpdate({ _id: id as never }, upd({ ...patch, updatedAt: now() }), { returnDocument: 'after' }),
    );
  }

  /* idempotency + locks */
  async idemClaim(key: string, ttlSec: number) {
    try {
      await this.col('idem').insertOne({
        _id: key as never,
        state: 'pending',
        createdAt: now(),
        expireAt: new Date(Date.now() + ttlSec * 1000),
      });
      return true;
    } catch (e) {
      if (isDup(e)) return false;
      throw e;
    }
  }
  async idemGet(key: string) {
    const d = await this.col('idem').findOne({ _id: key as never });
    return d ? ({ state: d.state, value: d.value, createdAt: d.createdAt } as IdemRec) : null;
  }
  async idemDone(key: string, value: unknown) {
    await this.col('idem').updateOne({ _id: key as never }, { $set: { state: 'done', value } });
  }
  async idemRelease(key: string) {
    await this.col('idem').deleteOne({ _id: key as never });
  }

  /* projects */
  insertProject(p: ProjectRec) {
    return this.insert('projects', p.id, p);
  }
  async getProject(id: string) {
    return out<ProjectRec>(await this.col('projects').findOne({ _id: id as never }));
  }
  async getProjectByCode(code: string) {
    return out<ProjectRec>(await this.col('projects').findOne({ code }));
  }
  async listProjects() {
    return outs<ProjectRec>(await this.col('projects').find().sort({ createdAt: -1 }).toArray());
  }
  async updateProject(id: string, patch: Partial<Omit<ProjectRec, 'id' | 'rev'>>, ifRev?: number) {
    const f: Document = { _id: id };
    if (ifRev !== undefined) f.rev = ifRev;
    return out<ProjectRec>(
      await this.col('projects').findOneAndUpdate(f, upd({ ...patch, updatedAt: now() }, { rev: 1 }), { returnDocument: 'after' }),
    );
  }
  async nextTaskSeq(projectId: string) {
    const d = await this.col('projects').findOneAndUpdate(
      { _id: projectId as never },
      { $inc: { taskSeq: 1 } },
      { returnDocument: 'after' },
    );
    if (!d) throw new Error('no such project');
    return d.taskSeq as number;
  }

  /* tasks */
  insertTask(t: TaskRec) {
    return this.insert('tasks', t.id, t);
  }
  async getTask(projectId: string, id: string) {
    return out<TaskRec>(await this.col('tasks').findOne({ _id: id as never, projectId }));
  }
  async listTasks(projectId: string) {
    return outs<TaskRec>(await this.col('tasks').find({ projectId }).sort({ order: 1 }).toArray());
  }
  async updateTask(projectId: string, id: string, patch: Partial<Omit<TaskRec, 'id' | 'projectId'>>, ifStatus?: TaskRec['status']) {
    const f: Document = { _id: id, projectId };
    if (ifStatus) f.status = ifStatus;
    return out<TaskRec>(
      await this.col('tasks').findOneAndUpdate(f, upd({ ...patch, updatedAt: now() }), { returnDocument: 'after' }),
    );
  }
  async deleteTask(projectId: string, id: string) {
    return (await this.col('tasks').deleteOne({ _id: id as never, projectId })).deletedCount === 1;
  }

  /* messages */
  insertMessage(m: MessageRec) {
    return this.insert('messages', m.id, m);
  }
  async getMessage(projectId: string, id: string) {
    return out<MessageRec>(await this.col('messages').findOne({ _id: id as never, projectId }));
  }
  async getMessageByClientMsgId(projectId: string, clientMsgId: string) {
    return out<MessageRec>(await this.col('messages').findOne({ projectId, clientMsgId }));
  }
  async updateMessage(projectId: string, id: string, patch: Partial<Pick<MessageRec, 'reactions' | 'resolved' | 'pinned'>>) {
    const u = upd(patch);
    if (!Object.keys(u).length) return this.getMessage(projectId, id);
    return out<MessageRec>(await this.col('messages').findOneAndUpdate({ _id: id as never, projectId }, u, { returnDocument: 'after' }));
  }
  async listMessages(projectId: string, q: { threadKey: string; before?: string; limit: number }) {
    const f: Document = { projectId, threadKey: q.threadKey };
    if (q.before) f.createdAt = { $lt: q.before };
    return outs<MessageRec>(await this.col('messages').find(f).sort({ createdAt: -1 }).limit(q.limit).toArray());
  }
  async countUnread(projectId: string, forRole: Role) {
    // ponytail: one count per thread the user has read + one for everything never read; fine for tens of threads
    const reads = (await this.col('reads').find({ projectId, role: forRole }).toArray()).filter((r) => r.threadKey !== TASKS_KEY);
    const msgs = this.col('messages');
    const base = { projectId, author: { $ne: forRole } };
    const counts = await Promise.all([
      msgs.countDocuments({ ...base, threadKey: { $nin: reads.map((r) => r.threadKey) } }),
      ...reads.map((r) => msgs.countDocuments({ ...base, threadKey: r.threadKey, createdAt: { $gt: r.at } })),
    ]);
    return counts.reduce((a, b) => a + b, 0);
  }

  /* read markers */
  async setRead(r: ReadRec) {
    await this.col('reads').updateOne(
      { _id: `${r.projectId}|${r.role}|${r.threadKey}` as never },
      { $setOnInsert: { projectId: r.projectId, role: r.role, threadKey: r.threadKey }, $max: { at: r.at } },
      { upsert: true },
    );
  }
  async listReads(projectId: string) {
    return outs<ReadRec>(await this.col('reads').find({ projectId }).toArray());
  }

  /* files */
  insertFile(f: FileRec) {
    return this.insert('files', f.id, f);
  }
  async getFile(projectId: string, id: string) {
    return out<FileRec>(await this.col('files').findOne({ _id: id as never, projectId }));
  }
  async listFiles(projectId: string) {
    return outs<FileRec>(await this.col('files').find({ projectId }).sort({ createdAt: -1 }).toArray());
  }

  /* activity */
  insertActivity(a: Activity) {
    return this.insert('activity', a.id, a);
  }
  async listActivity(projectId: string, q: { type?: Activity['type']; before?: string; limit: number }) {
    const f: Document = { projectId };
    if (q.type) f.type = q.type;
    if (q.before) f.createdAt = { $lt: q.before };
    return outs<Activity>(await this.col('activity').find(f).sort({ createdAt: -1 }).limit(q.limit).toArray());
  }
  async listActivitySince(since: string) {
    return outs<Activity>(await this.col('activity').find({ createdAt: { $gte: since } }).toArray());
  }

  /* devices */
  async upsertDevice(d: DeviceRec) {
    await this.col('devices').replaceOne({ _id: `${d.projectId}|${d.token}` as never }, { ...d }, { upsert: true });
    const old = await this.col('devices').find({ projectId: d.projectId }).sort({ createdAt: -1 }).skip(MAX_DEVICES).toArray();
    if (old.length) await this.col('devices').deleteMany({ _id: { $in: old.map((o) => o._id) } });
  }
  async listDevices(projectId: string) {
    return outs<DeviceRec>(await this.col('devices').find({ projectId }).toArray());
  }
  async deleteDevicesByToken(tokens: string[]) {
    if (tokens.length) await this.col('devices').deleteMany({ token: { $in: tokens } });
  }
  async deleteDevicesByProject(projectId: string) {
    await this.col('devices').deleteMany({ projectId });
  }

  /* pushes */
  enqueuePush(j: PushJob) {
    return this.insert('pushes', j.id, j);
  }
  async duePushes(at: string, limit: number) {
    return outs<PushJob>(await this.col('pushes').find({ sendAfter: { $lte: at } }).sort({ sendAfter: 1 }).limit(limit).toArray());
  }
  async deletePushes(ids: string[]) {
    if (ids.length) await this.col('pushes').deleteMany({ _id: { $in: ids as never[] } });
  }

  async ping() {
    await this.db.command({ ping: 1 });
  }
  async close() {
    await this.client.close();
  }
}
