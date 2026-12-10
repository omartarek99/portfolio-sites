/**
 * The three things a client can do to a task, each optimistic with rollback:
 * tick a checklist item, approve, request changes. Plain functions over a QueryClient + VizoApi so they are testable.
 * Tasks live in two caches (the list and `overview.waitingOnMe`); both are patched together.
 */
import type { QueryClient } from '@tanstack/react-query';
import { ApiError, isWaitingOnClient, type ErrorCode, type ProjectOverview, type Task, type VizoApi } from '@vizo/shared';
import { qk } from '@/lib/queryClient';
import { setChecked } from './taskLogic';

export type ActionResult = { ok: true } | { ok: false; code: ErrorCode };

const failure = (e: unknown): ActionResult => ({ ok: false, code: e instanceof ApiError ? e.code : 'server' });

/** Replace-or-append one task in a list. */
export const upsertTask = (list: Task[], t: Task): Task[] => (list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [...list, t]);

/** Apply `f` to one task in both caches; a task that stops being "waiting on me" leaves the overview list. */
function patch(qc: QueryClient, pid: string, taskId: string, f: (t: Task) => Task) {
  qc.setQueryData<Task[]>(qk.tasks(pid), (old) => old?.map((t) => (t.id === taskId ? f(t) : t)));
  qc.setQueryData<ProjectOverview>(qk.overview(pid), (old) =>
    old && { ...old, waitingOnMe: old.waitingOnMe.map((t) => (t.id === taskId ? f(t) : t)).filter(isWaitingOnClient) },
  );
}

/** Overlapping actions share one refresh: the last one to settle refetches, so a stale reply can't undo a newer tick. */
let inflight = 0;
const settle = (qc: QueryClient, pid: string, taskId: string) => {
  if (--inflight > 0) return;
  void qc.invalidateQueries({ queryKey: qk.tasks(pid) });
  void qc.invalidateQueries({ queryKey: qk.overview(pid) });
  void qc.invalidateQueries({ queryKey: [...qk.project(pid), 'activity'] }); // history line + milestone/progress
  void qc.invalidateQueries({ queryKey: qk.messages(pid, { kind: 'task', id: taskId }) }); // the note we just sent
};

/**
 * Tick / untick a checklist item. Rolls back only that item (`prevDone`), so two quick taps on different items
 * never clobber each other.
 */
export async function toggleCheck(
  qc: QueryClient,
  api: VizoApi,
  pid: string,
  taskId: string,
  itemId: string,
  done: boolean,
  prevDone = !done,
): Promise<ActionResult> {
  inflight++;
  patch(qc, pid, taskId, (t) => setChecked(t, itemId, done));
  try {
    await api.taskAction(pid, taskId, { action: 'toggle_check', checklistId: itemId, done });
    return { ok: true };
  } catch (e) {
    patch(qc, pid, taskId, (t) => setChecked(t, itemId, prevDone));
    return failure(e);
  } finally {
    settle(qc, pid, taskId);
  }
}

/** Approve (→ done) or send back with a note (→ in progress). One at a time per task (the UI disables the buttons), so a snapshot rollback is safe. */
export async function reviewTask(
  qc: QueryClient,
  api: VizoApi,
  pid: string,
  taskId: string,
  action: { action: 'approve' } | { action: 'changes'; note: string },
): Promise<ActionResult> {
  const snap = { tasks: qc.getQueryData<Task[]>(qk.tasks(pid)), overview: qc.getQueryData<ProjectOverview>(qk.overview(pid)) };
  inflight++;
  patch(qc, pid, taskId, (t) => ({ ...t, status: action.action === 'approve' ? 'done' : 'in_progress' }));
  try {
    await api.taskAction(pid, taskId, action);
    return { ok: true };
  } catch (e) {
    qc.setQueryData(qk.tasks(pid), snap.tasks);
    qc.setQueryData(qk.overview(pid), snap.overview);
    return failure(e);
  } finally {
    settle(qc, pid, taskId);
  }
}
