import { DEMO_CODE, demoData, threadKey } from '@vizo/shared';
import { TASKS_KEY, type Store } from './store';

const MIN = 60_000;

/** Seeds the shared demo project (code BAKE24). Idempotent: returns false when it already exists. */
export async function seedDemo(store: Store, now = new Date()): Promise<boolean> {
  if (await store.getProjectByCode(DEMO_CODE)) return false;
  const d = demoData('en', now);
  const { percentDone: _p, unread: _u, ...project } = d.project;
  void _p;
  void _u;
  const pid = project.id;
  await store.insertProject({ ...project, rev: 0, tokenVersion: 0, locale: 'en', taskSeq: d.tasks.length, prefs: d.prefs });
  for (const t of d.tasks) await store.insertTask({ ...t, visibleToClient: true, lastActor: t.isRequest ? 'client' : 'omar' });
  for (const m of d.messages) await store.insertMessage({ ...m, threadKey: threadKey(m.threadParent) });
  for (const f of d.files) await store.insertFile({ ...f, key: `demo/${f.id}`, url: f.url });
  for (const a of [...d.activity].reverse()) await store.insertActivity(a);
  // read markers reproduce the demo's "2 unread messages, 1 changed task" state
  const general = d.messages.filter((m) => m.threadParent === null);
  const at = (i: number) => general[i]!.createdAt;
  await store.setRead({ projectId: pid, role: 'client', threadKey: 'general', at: at(2) });
  await store.setRead({ projectId: pid, role: 'client', threadKey: 'task:tsk_2', at: d.messages.at(-1)!.createdAt });
  await store.setRead({ projectId: pid, role: 'client', threadKey: TASKS_KEY, at: new Date(now.getTime() - 120 * MIN).toISOString() });
  await store.setRead({ projectId: pid, role: 'omar', threadKey: 'general', at: at(4) });
  return true;
}
