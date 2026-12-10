import { demoData, isWaitingOnClient, type Task } from '@vizo/shared';
import type { FailedJob, Job } from '@/lib/outbox';
import {
  REQUEST_KIND,
  buildRequests,
  checklistProgress,
  columnCounts,
  columnTasks,
  dueState,
  filterTasks,
  groupByMilestone,
  selectWaiting,
  setChecked,
  sortTasks,
  tickLock,
} from './taskLogic';

const NOW = new Date('2026-12-09T10:00:00Z');
const { project, tasks } = demoData('en', NOW);
const keys = (ts: Task[]) => ts.map((t) => t.key);
const open = tasks.filter((t) => !t.isRequest);

describe('filters', () => {
  it('each chip selects what it says, and active chips narrow together', () => {
    const at = NOW.getTime();
    expect(keys(filterTasks(tasks, ['mine'], at))).toEqual(['VZ-1', 'VZ-4']);
    expect(keys(filterTasks(tasks, ['waiting'], at))).toEqual(['VZ-1', 'VZ-2', 'VZ-4']);
    expect(keys(filterTasks(tasks, ['blocked'], at))).toEqual(['VZ-8']);
    expect(keys(filterTasks(tasks, ['dueWeek'], at))).toEqual(['VZ-1', 'VZ-2', 'VZ-3', 'VZ-4']);
    expect(keys(filterTasks(tasks, ['mine', 'waiting'], at))).toEqual(['VZ-1', 'VZ-4']);
    expect(keys(filterTasks(tasks, ['mine', 'blocked'], at))).toEqual([]);
    expect(filterTasks(tasks, [], at)).toBe(tasks);
  });

  it('"due this week" includes overdue work but never finished work', () => {
    const late = { ...open[0]!, id: 'late', key: 'VZ-90', dueDate: new Date(NOW.getTime() - 3 * 86_400_000).toISOString() };
    const doneLate = { ...late, id: 'late2', key: 'VZ-91', status: 'done' as const };
    expect(keys(filterTasks([late, doneLate], ['dueWeek'], NOW.getTime()))).toEqual(['VZ-90']);
  });
});

describe('sort', () => {
  it('priority first (ties by due date), finished tasks sink', () => {
    const sorted = sortTasks(open, 'priority');
    expect(keys(sorted).slice(0, 2)).toEqual(['VZ-2', 'VZ-1']); // both high; VZ-2 is due first
    expect(keys(sorted).slice(-3).sort()).toEqual(['VZ-5', 'VZ-6', 'VZ-7']); // the done ones
  });
  it('due date first, undated last among open tasks', () => {
    const sorted = sortTasks(open, 'due');
    expect(keys(sorted).slice(0, 4)).toEqual(['VZ-2', 'VZ-1', 'VZ-3', 'VZ-4']);
    expect(sorted.findIndex((t) => t.key === 'VZ-8')).toBeGreaterThan(3);
    expect(tasks[0]).toBe(tasks.find((t) => t.key === 'VZ-1')); // input untouched
  });
});

describe('group by milestone', () => {
  it('current milestone first, then upcoming, then finished ones; no-milestone last', () => {
    const loose = { ...open[0]!, id: 'x', key: 'VZ-99', milestoneKey: undefined };
    const groups = groupByMilestone([...open, loose], project.milestones);
    expect(groups.map((g) => g.key)).toEqual(['design', 'build', 'delivered', 'brief', 'discovery', 'none']);
    expect(groups[0]!.tasks.every((t) => t.milestoneKey === 'design')).toBe(true);
  });
  it('without milestone data falls back to workflow order', () => {
    expect(groupByMilestone(open).map((g) => g.key)).toEqual(['brief', 'discovery', 'design', 'build', 'delivered']);
  });
});

describe('board columns', () => {
  it('counts and lists exclude requests (they have their own lane)', () => {
    expect(columnCounts(tasks)).toEqual({ todo: 6, in_progress: 1, client_review: 1, done: 3 });
    expect(keys(columnTasks(tasks, 'client_review'))).toEqual(['VZ-2']);
    expect(columnTasks(tasks, 'todo').some((t) => t.isRequest)).toBe(false);
  });
  it('Done shows the newest first', () => {
    expect(keys(columnTasks(tasks, 'done'))[0]).toBe('VZ-5'); // finished most recently in the demo
  });
});

describe('waiting on me', () => {
  it('selects assigned-to-client and client-review tasks, soonest due first', () => {
    expect(keys(selectWaiting(tasks))).toEqual(['VZ-2', 'VZ-1', 'VZ-4']);
  });
  it('overdue floats to the top; done tasks and requests are never waiting', () => {
    const overdue = { ...tasks.find((t) => t.key === 'VZ-4')!, dueDate: new Date(NOW.getTime() - 86_400_000).toISOString() };
    const asRequest = { ...overdue, id: 'r', key: 'VZ-98', isRequest: true };
    const done = { ...overdue, id: 'd', key: 'VZ-97', status: 'done' as const };
    expect(keys(selectWaiting([...tasks.filter((t) => t.key !== 'VZ-4'), overdue, asRequest, done]).slice(0, 1))).toEqual(['VZ-4']);
    expect(selectWaiting([asRequest, done])).toEqual([]);
    expect(selectWaiting(tasks).every(isWaitingOnClient)).toBe(true);
  });
});

describe('due dates', () => {
  const at = NOW.getTime();
  const day = (n: number) => new Date(at + n * 86_400_000).toISOString();
  it('flags overdue, today, tomorrow; finished tasks are never overdue', () => {
    expect(dueState({ dueDate: day(-2), status: 'todo' }, at)).toBe('overdue');
    expect(dueState({ dueDate: day(0), status: 'todo' }, at)).toBe('today');
    expect(dueState({ dueDate: day(1), status: 'todo' }, at)).toBe('tomorrow');
    expect(dueState({ dueDate: day(5), status: 'todo' }, at)).toBe('later');
    expect(dueState({ dueDate: day(-2), status: 'done' }, at)).toBe('later');
    expect(dueState({ status: 'todo' }, at)).toBeNull();
  });
});

describe('checklist', () => {
  const t1 = tasks.find((t) => t.key === 'VZ-3')!;
  it('progress and the immutable tick', () => {
    expect(checklistProgress(t1)).toEqual({ done: 2, total: 3, pct: 67 });
    const next = setChecked(t1, 'c3', true);
    expect(checklistProgress(next).pct).toBe(100);
    expect(checklistProgress(t1).done).toBe(2); // original untouched
  });
  it('the client may only tick their own items, and not on a finished task', () => {
    expect(tickLock(t1, { assignee: 'omar' })).toBe('omar');
    expect(tickLock(t1, { assignee: 'client' })).toBeNull();
    expect(tickLock({ status: 'done' }, { assignee: 'client' })).toBe('done');
  });
});

describe('requests lane', () => {
  const job = (id: string, payload: unknown, createdAt: number): Job => ({ id, kind: REQUEST_KIND, payload, createdAt, attempts: 0, nextAt: 0 });
  const bad = (id: string, payload: unknown, at: number): FailedJob => ({ id, kind: REQUEST_KIND, payload, code: 'invalid', at });
  const now = Date.now();

  it('shows queued jobs as Pending cards, failed sends, and server requests, newest first', () => {
    const jobs = [job('j1', { projectId: project.id, title: 'Warmer footer' }, now)];
    const failed = [bad('f1', { projectId: project.id, title: 'Add a map', description: 'Doha' }, now - 1000)];
    const list = buildRequests(tasks, jobs, failed, project.id);
    expect(list.map((r) => [r.state, r.title])).toEqual([
      ['sending', 'Warmer footer'],
      ['failed', 'Add a map'],
      ['pending', 'Can we make the hero background warmer?'],
    ]);
    expect(list[2]).toMatchObject({ key: 'VZ-10', taskId: 'tsk_10' });
  });

  it('ignores other projects, other kinds and corrupt payloads', () => {
    const jobs = [
      job('a', { projectId: 'someone-else', title: 'Nope nope' }, now),
      job('b', { projectId: project.id, title: 'x' }, now), // too short for CreateRequest
      { ...job('c', { projectId: project.id, title: 'Chat thing' }, now), kind: 'message' },
    ];
    expect(buildRequests([], jobs, [], project.id)).toEqual([]);
  });
});
