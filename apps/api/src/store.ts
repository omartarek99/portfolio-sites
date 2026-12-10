/**
 * Persistence seam. Two implementations (memory.ts, mongo.ts) are exercised by ONE shared test suite.
 * Rules baked into the shape of this API:
 *  - every project-scoped method takes `projectId` and filters on it (IDOR defence lives in the query, not the caller);
 *  - `patch` values of `undefined` mean "unset that field";
 *  - unique violations throw DuplicateError.
 */
import type {
  Activity,
  ActivityType,
  Brief,
  FileRef,
  Locale,
  Message,
  MilestoneKey,
  NotificationPrefs,
  Project,
  Role,
  Task,
  TaskStatus,
} from '@vizo/shared';

export const BRIEF_STATUSES = ['new', 'contacted', 'won', 'lost', 'archived'] as const;
export type BriefStatus = (typeof BRIEF_STATUSES)[number];

export interface BriefRec {
  id: string;
  refCode: string;
  service: Brief['service'];
  budget: Brief['budget'];
  deadline: Brief['deadline'];
  name?: string;
  details?: string;
  files: FileRef[];
  locale: Locale;
  status: BriefStatus;
  /** Omar's private note */
  note?: string;
  createdAt: string;
  updatedAt: string;
}

/** `percentDone` and `unread` are derived at read time, everything else lives here. */
export interface ProjectRec extends Omit<Project, 'percentDone' | 'unread'> {
  /** optimistic-concurrency counter, bumped by every updateProject */
  rev: number;
  /** embedded in client JWTs (`tv`); bumping it revokes every token issued for this project */
  tokenVersion: number;
  locale: Locale;
  /** last issued task number (VZ-<n>) */
  taskSeq: number;
  prefs?: NotificationPrefs;
  deletionRequestedAt?: string;
  briefId?: string;
}

export interface TaskRec extends Task {
  /** internal tasks are never returned to, or broadcast to, clients */
  visibleToClient: boolean;
  lastActor: 'omar' | 'client';
}

export interface MessageRec extends Message {
  /** 'general' | `${kind}:${id}` — indexed column for thread filtering */
  threadKey: string;
}

export interface FileRec {
  id: string;
  projectId: string;
  key: string;
  /** external URL used verbatim instead of a signed storage URL (demo seed only) */
  url?: string;
  name: string;
  type: string;
  size: number;
  milestoneKey?: MilestoneKey;
  uploadedBy: Role;
  kind: 'deliverable' | 'upload';
  version: number;
  createdAt: string;
}

export interface DeviceRec {
  token: string;
  projectId: string;
  locale: Locale;
  platform: 'android';
  createdAt: string;
}

/** `threadKey` is 'general' | `${kind}:${id}` | 'tasks' (the task board). */
export interface ReadRec {
  projectId: string;
  role: Role;
  threadKey: string;
  at: string;
}
export const TASKS_KEY = 'tasks';

export type PushKind = 'message' | 'task_assigned' | 'task_review' | 'task_update' | 'file' | 'request' | 'digest' | 'manual';
export interface PushJob {
  id: string;
  projectId: string;
  kind: PushKind;
  important: boolean;
  link: string;
  vars: Record<string, string>;
  sendAfter: string;
  createdAt: string;
}

export interface IdemRec {
  state: 'pending' | 'done';
  value?: unknown;
  createdAt: string;
}

export interface Store {
  /* briefs */
  insertBrief(b: BriefRec): Promise<void>;
  getBrief(id: string): Promise<BriefRec | null>;
  listBriefs(q: { status?: BriefStatus; before?: string; limit: number }): Promise<BriefRec[]>;
  updateBrief(id: string, patch: Partial<Pick<BriefRec, 'status' | 'note'>>): Promise<BriefRec | null>;

  /** idempotency keys + job locks: claim → (done | release). TTL-expired automatically. */
  idemClaim(key: string, ttlSec: number): Promise<boolean>;
  idemGet(key: string): Promise<IdemRec | null>;
  idemDone(key: string, value: unknown): Promise<void>;
  idemRelease(key: string): Promise<void>;

  /* projects */
  insertProject(p: ProjectRec): Promise<void>;
  getProject(id: string): Promise<ProjectRec | null>;
  getProjectByCode(code: string): Promise<ProjectRec | null>;
  listProjects(): Promise<ProjectRec[]>;
  /** Applies `patch`, bumps `rev`. With `ifRev`, only if the stored rev still matches (null otherwise). */
  updateProject(id: string, patch: Partial<Omit<ProjectRec, 'id' | 'rev'>>, ifRev?: number): Promise<ProjectRec | null>;
  /** Atomically reserves the next VZ-<n> number. */
  nextTaskSeq(projectId: string): Promise<number>;

  /* tasks */
  insertTask(t: TaskRec): Promise<void>;
  getTask(projectId: string, id: string): Promise<TaskRec | null>;
  /** sorted by `order` ascending */
  listTasks(projectId: string): Promise<TaskRec[]>;
  /** With `ifStatus`, only applies while the task is still in that status (null otherwise). */
  updateTask(
    projectId: string,
    id: string,
    patch: Partial<Omit<TaskRec, 'id' | 'projectId'>>,
    ifStatus?: TaskStatus,
  ): Promise<TaskRec | null>;
  deleteTask(projectId: string, id: string): Promise<boolean>;

  /* messages */
  insertMessage(m: MessageRec): Promise<void>; // unique (projectId, clientMsgId)
  getMessage(projectId: string, id: string): Promise<MessageRec | null>;
  getMessageByClientMsgId(projectId: string, clientMsgId: string): Promise<MessageRec | null>;
  updateMessage(
    projectId: string,
    id: string,
    patch: Partial<Pick<MessageRec, 'reactions' | 'resolved' | 'pinned'>>,
  ): Promise<MessageRec | null>;
  /** newest first; `before` is an exclusive createdAt cursor */
  listMessages(projectId: string, q: { threadKey: string; before?: string; limit: number }): Promise<MessageRec[]>;
  /** messages NOT written by `forRole`, newer than that role's per-thread read marker */
  countUnread(projectId: string, forRole: Role): Promise<number>;

  /* read markers (monotonic: an older `at` never wins) */
  setRead(r: ReadRec): Promise<void>;
  listReads(projectId: string): Promise<ReadRec[]>;

  /* files */
  insertFile(f: FileRec): Promise<void>;
  getFile(projectId: string, id: string): Promise<FileRec | null>;
  /** newest first */
  listFiles(projectId: string): Promise<FileRec[]>;

  /* activity */
  insertActivity(a: Activity): Promise<void>;
  /** newest first */
  listActivity(projectId: string, q: { type?: ActivityType; before?: string; limit: number }): Promise<Activity[]>;
  /** every project, createdAt >= since (digest) */
  listActivitySince(since: string): Promise<Activity[]>;

  /* devices */
  upsertDevice(d: DeviceRec): Promise<void>;
  listDevices(projectId: string): Promise<DeviceRec[]>;
  deleteDevicesByToken(tokens: string[]): Promise<void>;
  deleteDevicesByProject(projectId: string): Promise<void>;

  /* deferred / bundled pushes */
  enqueuePush(j: PushJob): Promise<void>;
  duePushes(now: string, limit: number): Promise<PushJob[]>;
  deletePushes(ids: string[]): Promise<void>;

  ping(): Promise<void>;
  close(): Promise<void>;
}

/** Shared by both stores: how many of a project's devices we keep (oldest dropped). */
export const MAX_DEVICES = 10;

/** Applies a patch with the "undefined = unset" rule (memory store + Mongo `$set/$unset` builder). */
export function applyPatch<T extends object>(rec: T, patch: Partial<T>): T {
  const out = { ...rec } as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete out[k];
    else out[k] = v;
  }
  return out as T;
}
