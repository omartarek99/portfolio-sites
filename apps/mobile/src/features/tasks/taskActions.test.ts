import { QueryClient } from '@tanstack/react-query';
import { ApiError, demoData, summarize, type ProjectOverview, type Task, type VizoApi } from '@vizo/shared';
import { qk } from '@/lib/queryClient';
import { reviewTask, toggleCheck } from './taskActions';

const { project, tasks } = demoData('en', new Date('2026-12-09T10:00:00Z'));
const PID = project.id;

const setup = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } }); // no GC timers keeping jest alive
  qc.setQueryData(qk.tasks(PID), tasks);
  qc.setQueryData(qk.overview(PID), summarize(project, tasks));
  const taskAction = jest.fn();
  const api = { taskAction } as unknown as VizoApi;
  const list = () => qc.getQueryData<Task[]>(qk.tasks(PID))!;
  const find = (key: string) => list().find((t) => t.key === key)!;
  const waiting = () => qc.getQueryData<ProjectOverview>(qk.overview(PID))!.waitingOnMe.map((t) => t.key);
  return { qc, api, taskAction, find, waiting };
};

describe('checklist tick (optimistic, rolls back on failure)', () => {
  it('flips immediately in both caches, before the server answers', async () => {
    const { qc, api, taskAction, find } = setup();
    let answer!: () => void;
    taskAction.mockReturnValue(new Promise<void>((r) => (answer = r)));

    const run = toggleCheck(qc, api, PID, 'tsk_1', 'c2', true);
    expect(find('VZ-1').checklist.find((c) => c.id === 'c2')!.done).toBe(true); // optimistic
    expect(qc.getQueryData<ProjectOverview>(qk.overview(PID))!.waitingOnMe.find((t) => t.key === 'VZ-1')!.checklist[1]!.done).toBe(true);
    answer();
    expect(await run).toEqual({ ok: true });
    expect(taskAction).toHaveBeenCalledWith(PID, 'tsk_1', { action: 'toggle_check', checklistId: 'c2', done: true });
  });

  it('rolls back just that item when the server refuses, and reports why', async () => {
    const { qc, api, taskAction, find } = setup();
    taskAction.mockRejectedValue(new ApiError('forbidden', 403));
    const r = await toggleCheck(qc, api, PID, 'tsk_1', 'c2', true);
    expect(r).toEqual({ ok: false, code: 'forbidden' });
    expect(find('VZ-1').checklist.find((c) => c.id === 'c2')!.done).toBe(false);
    expect(find('VZ-1').checklist.find((c) => c.id === 'c1')!.done).toBe(true); // untouched
  });

  it('two quick taps on different items: one failing does not undo the other', async () => {
    const { qc, api, taskAction, find } = setup();
    taskAction.mockRejectedValueOnce(new ApiError('offline')).mockResolvedValueOnce(undefined);
    const [a, b] = await Promise.all([toggleCheck(qc, api, PID, 'tsk_1', 'c2', true), toggleCheck(qc, api, PID, 'tsk_1', 'c1', false)]);
    expect(a.ok).toBe(false);
    expect(b.ok).toBe(true);
    const items = find('VZ-1').checklist;
    expect(items.find((c) => c.id === 'c2')!.done).toBe(false); // rolled back
    expect(items.find((c) => c.id === 'c1')!.done).toBe(false); // kept
  });
});

describe('approve / request changes', () => {
  it('approve: leaves "waiting on me" at once and becomes Done', async () => {
    const { qc, api, taskAction, find, waiting } = setup();
    taskAction.mockResolvedValue(undefined);
    const run = reviewTask(qc, api, PID, 'tsk_2', { action: 'approve' });
    expect(find('VZ-2').status).toBe('done');
    expect(waiting()).not.toContain('VZ-2');
    expect((await run).ok).toBe(true);
  });

  it('request changes: back to In progress with the note sent to the server', async () => {
    const { qc, api, taskAction, find } = setup();
    taskAction.mockResolvedValue(undefined);
    await reviewTask(qc, api, PID, 'tsk_2', { action: 'changes', note: 'Bigger headline' });
    expect(find('VZ-2').status).toBe('in_progress');
    expect(taskAction).toHaveBeenCalledWith(PID, 'tsk_2', { action: 'changes', note: 'Bigger headline' });
  });

  it('a failure restores the task AND its place in "waiting on me"', async () => {
    const { qc, api, taskAction, find, waiting } = setup();
    taskAction.mockRejectedValue(new ApiError('server', 500));
    const r = await reviewTask(qc, api, PID, 'tsk_2', { action: 'approve' });
    expect(r).toEqual({ ok: false, code: 'server' });
    expect(find('VZ-2').status).toBe('client_review');
    expect(waiting()).toContain('VZ-2');
  });
});
