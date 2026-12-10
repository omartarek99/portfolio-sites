/**
 * Pure patches for the persisted query caches (messages / tasks / activity). Used by the socket, the outbox handler
 * and the optimistic mutations, so there is exactly one definition of "dedupe and keep newest-first".
 * Every function returns the SAME reference when nothing changed (no pointless re-renders).
 */
import type { Activity, Message, Role, Task } from '@vizo/shared';
import type { ActivityPages, MessagePages } from '@/lib/queries';

const same = (a: Message, b: Message) => a.id === b.id || a.clientMsgId === b.clientMsgId;

/**
 * Insert or replace one message. Dedupes by id AND clientMsgId, so an optimistic send, the HTTP response and the
 * socket echo of the same message collapse into one. New ones go into the newest page, ordered by createdAt (desc).
 * `seenByOther` never regresses: the server's `message:update` payload always says false.
 */
export function upsertMessage(data: MessagePages | undefined, m: Message): MessagePages | undefined {
  if (!data?.pages.length) return data;
  let hit = false;
  const pages = data.pages.map((p) => {
    const i = p.findIndex((x) => same(x, m));
    if (i < 0) return p;
    hit = true;
    return p.map((x, j) => (j === i ? { ...m, seenByOther: x.seenByOther || m.seenByOther } : x));
  });
  if (hit) return { ...data, pages };
  const first = pages[0] ?? [];
  const at = first.findIndex((x) => x.createdAt <= m.createdAt);
  return { ...data, pages: [at < 0 ? [...first, m] : [...first.slice(0, at), m, ...first.slice(at)], ...pages.slice(1)] };
}

/** Apply `f` to the message with this id (optimistic edits and their rollback). */
export function patchMessage(data: MessagePages | undefined, id: string, f: (m: Message) => Message): MessagePages | undefined {
  if (!data) return data;
  let hit = false;
  const pages = data.pages.map((p) => (p.some((m) => m.id === id) ? ((hit = true), p.map((m) => (m.id === id ? f(m) : m))) : p));
  return hit ? { ...data, pages } : data;
}

/** Same rule as the server: toggle `who`'s reaction, drop emptied reactions. */
export function toggleReaction(m: Message, emoji: string, who: Role = 'client'): Message {
  const cur = m.reactions.find((r) => r.emoji === emoji);
  const reactions = !cur
    ? [...m.reactions, { emoji, by: [who] }]
    : m.reactions
        .map((r) => (r.emoji !== emoji ? r : { ...r, by: r.by.includes(who) ? r.by.filter((b) => b !== who) : [...r.by, who] }))
        .filter((r) => r.by.length);
  return { ...m, reactions };
}

/** Omar read the thread up to `upTo` → my messages up to then are "seen". */
export function markSeen(data: MessagePages | undefined, upTo: string): MessagePages | undefined {
  if (!data) return data;
  let hit = false;
  const pages = data.pages.map((p) => {
    if (!p.some((m) => m.author === 'client' && !m.seenByOther && m.createdAt <= upTo)) return p;
    hit = true;
    return p.map((m) => (m.author === 'client' && !m.seenByOther && m.createdAt <= upTo ? { ...m, seenByOther: true } : m));
  });
  return hit ? { ...data, pages } : data;
}

/** All loaded messages, newest first, each id once (a page refetch can overlap the socket's inserts). */
export function flattenPages(data: MessagePages | undefined): Message[] {
  const seen = new Set<string>();
  const out: Message[] = [];
  for (const p of data?.pages ?? []) for (const m of p) if (!seen.has(m.id)) (seen.add(m.id), out.push(m));
  return out;
}

export function patchTasks(tasks: Task[] | undefined, t: Task): Task[] | undefined {
  if (!tasks) return tasks;
  return tasks.some((x) => x.id === t.id) ? tasks.map((x) => (x.id === t.id ? t : x)) : [...tasks, t].sort((a, b) => a.order - b.order);
}

export function prependActivity(data: ActivityPages | undefined, a: Activity): ActivityPages | undefined {
  if (!data?.pages.length || data.pages.some((p) => p.some((x) => x.id === a.id))) return data;
  return { ...data, pages: [[a, ...data.pages[0]!], ...data.pages.slice(1)] };
}
