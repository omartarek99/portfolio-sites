/** Pure task rules for the client app: filter / sort / group, board columns, due dates, checklist maths, request lane. */
import { z } from 'zod';
import {
  CreateRequest,
  MILESTONE_KEYS,
  PRIORITY_RANK,
  TASK_STATUSES,
  isWaitingOnClient,
  type ChecklistItem,
  type Milestone,
  type MilestoneKey,
  type Task,
  type TaskStatus,
} from '@vizo/shared';
import type { FailedJob, Job } from '@/lib/outbox';

const DAY = 86_400_000;

/** Codes (VZ-12) inside Arabic sentences must keep their own direction. */
export const ltr = (s: string) => `\u200E${s}\u200E`;

const startOfDay = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const dueMs = (t: Pick<Task, 'dueDate'>) => (t.dueDate ? Date.parse(t.dueDate) : Infinity);

/* ───────────── due dates ───────────── */

export type DueState = 'overdue' | 'today' | 'tomorrow' | 'later';

/** Calendar-day comparison in the device's zone. A finished task is never "overdue". */
export function dueState(t: Pick<Task, 'dueDate' | 'status'>, now = Date.now()): DueState | null {
  if (!t.dueDate) return null;
  const days = Math.round((startOfDay(Date.parse(t.dueDate)) - startOfDay(now)) / DAY);
  if (days < 0) return t.status === 'done' ? 'later' : 'overdue';
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'later';
}

/* ───────────── filters & sort (list view) ───────────── */

export const FILTERS = ['mine', 'waiting', 'dueWeek', 'blocked'] as const;
export type FilterKey = (typeof FILTERS)[number];
export const SORTS = ['priority', 'due'] as const;
export type SortKey = (typeof SORTS)[number];

const MATCH: Record<FilterKey, (t: Task, now: number) => boolean> = {
  mine: (t) => t.assignee === 'client',
  waiting: isWaitingOnClient,
  // today … +7 days, plus anything already overdue; finished work never counts
  dueWeek: (t, now) => t.status !== 'done' && dueMs(t) < startOfDay(now) + 8 * DAY,
  blocked: (t) => t.status !== 'done' && !!t.blockedReason,
};

/** Active filters narrow together (AND). */
export const filterTasks = (tasks: Task[], active: readonly FilterKey[], now = Date.now()) =>
  active.length ? tasks.filter((t) => active.every((f) => MATCH[f](t, now))) : tasks;

const byPriority = (a: Task, b: Task) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
const byDue = (a: Task, b: Task) => dueMs(a) - dueMs(b); // NaN (both undated) is falsy → falls through
const byDone = (a: Task, b: Task) => Number(a.status === 'done') - Number(b.status === 'done');

/** Finished tasks sink; then the chosen key; the other key and Omar's own order break ties. */
export const sortTasks = (tasks: Task[], by: SortKey): Task[] =>
  [...tasks].sort(
    (a, b) =>
      byDone(a, b) ||
      (by === 'priority' ? byPriority(a, b) || byDue(a, b) : byDue(a, b) || byPriority(a, b)) ||
      a.order - b.order,
  );

export type GroupKey = MilestoneKey | 'none';
export interface Group {
  key: GroupKey;
  tasks: Task[];
}

/** Current milestone first, then upcoming, then finished ones; tasks without a milestone last. */
export function groupByMilestone(tasks: Task[], milestones: readonly Milestone[] = []): Group[] {
  const rank = (k: MilestoneKey) =>
    ({ current: 0, upcoming: 1, done: 2 })[milestones.find((m) => m.key === k)?.status ?? 'upcoming'];
  const keys = [...MILESTONE_KEYS].sort((a, b) => rank(a) - rank(b) || MILESTONE_KEYS.indexOf(a) - MILESTONE_KEYS.indexOf(b));
  const groups: Group[] = [...keys, 'none' as const].map((key) => ({
    key,
    tasks: tasks.filter((t) => (t.milestoneKey ?? 'none') === key),
  }));
  return groups.filter((g) => g.tasks.length > 0);
}

/* ───────────── board ───────────── */

/** One status column: Omar's order, newest first for Done. Requests live in their own lane. */
export const columnTasks = (tasks: Task[], status: TaskStatus): Task[] =>
  tasks
    .filter((t) => !t.isRequest && t.status === status)
    .sort(status === 'done' ? (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) : (a, b) => a.order - b.order);

export const columnCounts = (tasks: Task[]): Record<TaskStatus, number> => {
  const out = Object.fromEntries(TASK_STATUSES.map((s) => [s, 0])) as Record<TaskStatus, number>;
  for (const t of tasks) if (!t.isRequest) out[t.status]++;
  return out;
};

/* ───────────── waiting on me ───────────── */

/** What the client must act on, most urgent first: earliest due (overdue naturally first), then priority; undated last. */
export const selectWaiting = (tasks: readonly Task[]): Task[] =>
  tasks.filter(isWaitingOnClient).sort((a, b) => byDue(a, b) || byPriority(a, b) || a.order - b.order);

/* ───────────── checklist ───────────── */

export function checklistProgress(t: Pick<Task, 'checklist'>) {
  const total = t.checklist.length;
  const done = t.checklist.filter((c) => c.done).length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

export const setChecked = <T extends Pick<Task, 'checklist'>>(t: T, itemId: string, done: boolean): T => ({
  ...t,
  checklist: t.checklist.map((c) => (c.id === itemId ? { ...c, done } : c)),
});

/** Why the client can't tick an item (null = they can). Mirrors the server rule `canClientTick`. */
export const tickLock = (t: Pick<Task, 'status'>, item: Pick<ChecklistItem, 'assignee'>): 'omar' | 'done' | null =>
  item.assignee !== 'client' ? 'omar' : t.status === 'done' ? 'done' : null;

/* ───────────── requests lane ───────────── */

/** outbox job kind; the job id doubles as the server Idempotency-Key */
export const REQUEST_KIND = 'request.create';
export const RequestJob = CreateRequest.extend({ projectId: z.string().min(1).max(64) });
export type RequestJob = z.infer<typeof RequestJob>;

export interface RequestItem {
  id: string;
  state: 'sending' | 'failed' | 'pending' | 'accepted' | 'declined';
  title: string;
  description?: string;
  /** server tasks only */
  key?: string;
  taskId?: string;
  reason?: string;
  at: number;
}

/** Optimistic pending cards (outbox) + failed sends + the server's requests, newest first, for one project. */
export function buildRequests(tasks: readonly Task[], jobs: readonly Job[], failed: readonly FailedJob[], projectId: string): RequestItem[] {
  const mine = (p: unknown) => {
    const r = RequestJob.safeParse(p);
    return r.success && r.data.projectId === projectId ? r.data : null;
  };
  const sending = jobs.flatMap((j) => {
    const p = mine(j.payload);
    return p && j.kind === REQUEST_KIND ? [{ id: j.id, state: 'sending' as const, title: p.title, description: p.description, at: j.createdAt }] : [];
  });
  const bad = failed.flatMap((j) => {
    const p = mine(j.payload);
    return p && j.kind === REQUEST_KIND ? [{ id: j.id, state: 'failed' as const, title: p.title, description: p.description, at: j.at }] : [];
  });
  const server = tasks
    .filter((t) => t.isRequest)
    .map((t) => ({
      id: t.id,
      taskId: t.id,
      key: t.key,
      state: t.requestState ?? 'pending',
      title: t.title,
      description: t.description,
      reason: t.declineReason,
      at: Date.parse(t.createdAt),
    }));
  return [...sending, ...bad, ...server].sort((a, b) => b.at - a.at);
}
