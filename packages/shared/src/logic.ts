/** Pure business rules shared by the API (authoritative) and the demo adapter / UI (mirror). */
import type { MilestoneKey, Project, ProjectKind, ProjectOverview, Role, Task } from './schemas';

/** Tasks the client must act on: assigned to them, or waiting on their review. Requests are never "waiting". */
export const isWaitingOnClient = (t: Task) =>
  !t.isRequest && t.status !== 'done' && (t.assignee === 'client' || t.status === 'client_review');

/** Pending/declined requests don't count toward project progress. */
const countsForProgress = (t: Task) => !t.isRequest || t.requestState === 'accepted';

export function percentDone(tasks: Task[]): number {
  const all = tasks.filter(countsForProgress);
  if (!all.length) return 0;
  return Math.round((all.filter((t) => t.status === 'done').length / all.length) * 100);
}

const sortByDate = (a: Task, b: Task) => (b.updatedAt > a.updatedAt ? 1 : -1);

export function summarize(project: Project, tasks: Task[]): ProjectOverview {
  const counted = tasks.filter(countsForProgress);
  const open = counted.filter((t) => t.status !== 'done');
  return {
    project: { ...project, percentDone: percentDone(tasks) },
    doneCount: counted.length - open.length,
    totalCount: counted.length,
    lastDone: counted
      .filter((t) => t.status === 'done')
      .sort(sortByDate)
      .slice(0, 3)
      .map((t) => ({ key: t.key, title: t.title, at: t.updatedAt })),
    next: open
      .filter((t) => t.status === 'in_progress' || t.status === 'todo')
      .sort((a, b) => a.order - b.order)
      .slice(0, 3)
      .map((t) => ({ key: t.key, title: t.title })),
    waitingOnMe: tasks.filter(isWaitingOnClient).sort((a, b) => (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9')),
  };
}

/** i18n label key under `projects:milestone.*` — video projects say Script/Production instead of Design/Build. */
export const milestoneLabelKey = (kind: ProjectKind, key: MilestoneKey) =>
  kind === 'video' && key === 'design' ? 'script' : kind === 'video' && key === 'build' ? 'production' : key;

/** 1-based index of the current milestone (for "Step 3 of 6"). */
export const currentStep = (p: Pick<Project, 'milestones'>) => {
  const i = p.milestones.findIndex((m) => m.status === 'current');
  return i === -1 ? p.milestones.length : i + 1;
};

/** Which roles an @-mention in `body` addresses. `@omar` / `@client` (case-insensitive; also `@عمر`). */
export function parseMentions(body: string): Role[] {
  const out = new Set<Role>();
  if (/(^|\s)@(vizo|omar|عمر)\b/iu.test(body)) out.add('omar');
  if (/(^|\s)@client\b/i.test(body)) out.add('client');
  return [...out];
}

/** Server rule + UI rule: what a client may do to a task right now. */
export const canClientReview = (t: Task) => t.status === 'client_review' && !t.isRequest;
export const canClientTick = (t: Task, itemAssignee: Role) => itemAssignee === 'client' && t.status !== 'done';

export const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 } as const;

/** Quiet-hours check in a fixed IANA zone — used by the worker; exported for tests/UI preview. */
export function inQuietHours(now: Date, q: { from: string; to: string }, tz = 'Asia/Qatar'): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
  const [h = '0', m = '0'] = parts.split(':');
  const cur = Number(h) * 60 + Number(m);
  const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const a = toMin(q.from);
  const b = toMin(q.to);
  return a <= b ? cur >= a && cur < b : cur >= a || cur < b; // window may wrap midnight
}
