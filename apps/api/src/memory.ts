import type { Activity, Role } from '@vizo/shared';
import { DuplicateError } from './errors';
import {
  MAX_DEVICES,
  applyPatch,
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

const c = <T>(v: T): T => structuredClone(v); // never hand out live references - the real DB can't
const byDesc = <T extends { createdAt: string; id: string }>(a: T, b: T) =>
  a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? 1 : -1;

/** In-memory Store: default when MONGO_URL is unset (dev, tests, demos). */
export class MemoryStore implements Store {
  private briefs = new Map<string, BriefRec>();
  private idem = new Map<string, IdemRec & { exp: number }>();
  private projects = new Map<string, ProjectRec>();
  private tasks = new Map<string, TaskRec>();
  private messages = new Map<string, MessageRec>();
  private reads = new Map<string, ReadRec>();
  private files = new Map<string, FileRec>();
  private activity: Activity[] = [];
  private devices = new Map<string, DeviceRec>();
  private pushes = new Map<string, PushJob>();

  /* briefs */
  async insertBrief(b: BriefRec) {
    if ([...this.briefs.values()].some((x) => x.refCode === b.refCode)) throw new DuplicateError('refCode');
    this.briefs.set(b.id, c(b));
  }
  async getBrief(id: string) {
    const b = this.briefs.get(id);
    return b ? c(b) : null;
  }
  async listBriefs(q: { status?: BriefRec['status']; before?: string; limit: number }) {
    return [...this.briefs.values()]
      .filter((b) => (!q.status || b.status === q.status) && (!q.before || b.createdAt < q.before))
      .sort(byDesc)
      .slice(0, q.limit)
      .map(c);
  }
  async updateBrief(id: string, patch: Partial<Pick<BriefRec, 'status' | 'note'>>) {
    const b = this.briefs.get(id);
    if (!b) return null;
    const n = applyPatch(b, { ...patch, updatedAt: new Date().toISOString() });
    this.briefs.set(id, n);
    return c(n);
  }

  /* idempotency + locks */
  private live(key: string) {
    const r = this.idem.get(key);
    if (r && r.exp <= Date.now()) {
      this.idem.delete(key);
      return undefined;
    }
    return r;
  }
  async idemClaim(key: string, ttlSec: number) {
    if (this.live(key)) return false;
    this.idem.set(key, { state: 'pending', createdAt: new Date().toISOString(), exp: Date.now() + ttlSec * 1000 });
    return true;
  }
  async idemGet(key: string) {
    const r = this.live(key);
    return r ? c({ state: r.state, value: r.value, createdAt: r.createdAt }) : null;
  }
  async idemDone(key: string, value: unknown) {
    const r = this.live(key);
    if (r) this.idem.set(key, { ...r, state: 'done', value: c(value) });
  }
  async idemRelease(key: string) {
    this.idem.delete(key);
  }

  /* projects */
  async insertProject(p: ProjectRec) {
    if ([...this.projects.values()].some((x) => x.code === p.code)) throw new DuplicateError('code');
    this.projects.set(p.id, c(p));
  }
  async getProject(id: string) {
    const p = this.projects.get(id);
    return p ? c(p) : null;
  }
  async getProjectByCode(code: string) {
    const p = [...this.projects.values()].find((x) => x.code === code);
    return p ? c(p) : null;
  }
  async listProjects() {
    return [...this.projects.values()].sort(byDesc).map(c);
  }
  async updateProject(id: string, patch: Partial<Omit<ProjectRec, 'id' | 'rev'>>, ifRev?: number) {
    const p = this.projects.get(id);
    if (!p || (ifRev !== undefined && p.rev !== ifRev)) return null;
    const n = applyPatch(p, { ...c(patch), rev: p.rev + 1, updatedAt: new Date().toISOString() });
    this.projects.set(id, n);
    return c(n);
  }
  async nextTaskSeq(projectId: string) {
    const p = this.projects.get(projectId);
    if (!p) throw new Error('no such project');
    p.taskSeq += 1;
    return p.taskSeq;
  }

  /* tasks */
  async insertTask(t: TaskRec) {
    this.tasks.set(t.id, c(t));
  }
  async getTask(projectId: string, id: string) {
    const t = this.tasks.get(id);
    return t && t.projectId === projectId ? c(t) : null;
  }
  async listTasks(projectId: string) {
    return [...this.tasks.values()]
      .filter((t) => t.projectId === projectId)
      .sort((a, b) => a.order - b.order)
      .map(c);
  }
  async updateTask(projectId: string, id: string, patch: Partial<Omit<TaskRec, 'id' | 'projectId'>>, ifStatus?: TaskRec['status']) {
    const t = this.tasks.get(id);
    if (!t || t.projectId !== projectId || (ifStatus && t.status !== ifStatus)) return null;
    const n = applyPatch(t, { ...c(patch), updatedAt: new Date().toISOString() });
    this.tasks.set(id, n);
    return c(n);
  }
  async deleteTask(projectId: string, id: string) {
    const t = this.tasks.get(id);
    return t && t.projectId === projectId ? this.tasks.delete(id) : false;
  }

  /* messages */
  async insertMessage(m: MessageRec) {
    if ([...this.messages.values()].some((x) => x.projectId === m.projectId && x.clientMsgId === m.clientMsgId)) {
      throw new DuplicateError('clientMsgId');
    }
    this.messages.set(m.id, c(m));
  }
  async getMessage(projectId: string, id: string) {
    const m = this.messages.get(id);
    return m && m.projectId === projectId ? c(m) : null;
  }
  async getMessageByClientMsgId(projectId: string, clientMsgId: string) {
    const m = [...this.messages.values()].find((x) => x.projectId === projectId && x.clientMsgId === clientMsgId);
    return m ? c(m) : null;
  }
  async updateMessage(projectId: string, id: string, patch: Partial<Pick<MessageRec, 'reactions' | 'resolved' | 'pinned'>>) {
    const m = this.messages.get(id);
    if (!m || m.projectId !== projectId) return null;
    const n = applyPatch<MessageRec>(m, c(patch));
    this.messages.set(id, n);
    return c(n);
  }
  async listMessages(projectId: string, q: { threadKey: string; before?: string; limit: number }) {
    return [...this.messages.values()]
      .filter((m) => m.projectId === projectId && m.threadKey === q.threadKey && (!q.before || m.createdAt < q.before))
      .sort(byDesc)
      .slice(0, q.limit)
      .map(c);
  }
  async countUnread(projectId: string, forRole: Role) {
    const seen = new Map(
      [...this.reads.values()].filter((r) => r.projectId === projectId && r.role === forRole).map((r) => [r.threadKey, r.at]),
    );
    let n = 0;
    for (const m of this.messages.values()) {
      if (m.projectId === projectId && m.author !== forRole && m.createdAt > (seen.get(m.threadKey) ?? '')) n++;
    }
    return n;
  }

  /* read markers */
  async setRead(r: ReadRec) {
    const k = `${r.projectId}|${r.role}|${r.threadKey}`;
    const cur = this.reads.get(k);
    if (!cur || cur.at < r.at) this.reads.set(k, c(r));
  }
  async listReads(projectId: string) {
    return [...this.reads.values()].filter((r) => r.projectId === projectId).map(c);
  }

  /* files */
  async insertFile(f: FileRec) {
    this.files.set(f.id, c(f));
  }
  async getFile(projectId: string, id: string) {
    const f = this.files.get(id);
    return f && f.projectId === projectId ? c(f) : null;
  }
  async listFiles(projectId: string) {
    return [...this.files.values()].filter((f) => f.projectId === projectId).sort(byDesc).map(c);
  }

  /* activity */
  async insertActivity(a: Activity) {
    this.activity.push(c(a));
  }
  async listActivity(projectId: string, q: { type?: Activity['type']; before?: string; limit: number }) {
    return this.activity
      .filter((a) => a.projectId === projectId && (!q.type || a.type === q.type) && (!q.before || a.createdAt < q.before))
      .sort(byDesc)
      .slice(0, q.limit)
      .map(c);
  }
  async listActivitySince(since: string) {
    return this.activity.filter((a) => a.createdAt >= since).map(c);
  }

  /* devices */
  async upsertDevice(d: DeviceRec) {
    this.devices.set(`${d.projectId}|${d.token}`, c(d));
    const mine = [...this.devices.entries()]
      .filter(([, x]) => x.projectId === d.projectId)
      .sort(([, a], [, b]) => (a.createdAt < b.createdAt ? 1 : -1));
    for (const [k] of mine.slice(MAX_DEVICES)) this.devices.delete(k);
  }
  async listDevices(projectId: string) {
    return [...this.devices.values()].filter((d) => d.projectId === projectId).map(c);
  }
  async deleteDevicesByToken(tokens: string[]) {
    for (const [k, d] of this.devices) if (tokens.includes(d.token)) this.devices.delete(k);
  }
  async deleteDevicesByProject(projectId: string) {
    for (const [k, d] of this.devices) if (d.projectId === projectId) this.devices.delete(k);
  }

  /* pushes */
  async enqueuePush(j: PushJob) {
    this.pushes.set(j.id, c(j));
  }
  async duePushes(now: string, limit: number) {
    return [...this.pushes.values()]
      .filter((j) => j.sendAfter <= now)
      .sort((a, b) => (a.sendAfter < b.sendAfter ? -1 : 1))
      .slice(0, limit)
      .map(c);
  }
  async deletePushes(ids: string[]) {
    for (const id of ids) this.pushes.delete(id);
  }

  async ping() {}
  async close() {}
}
