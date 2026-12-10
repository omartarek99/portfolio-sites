/** Display model for a conversation: pending/failed sends merged in, and the list rows (day labels, "N new", grouping). */
import type { Message, SendMessage } from '@vizo/shared';

/** A server message, or one that only exists in the outbox yet (`local`). Its key (clientMsgId) is the same before and after sending. */
export type ChatMessage = Message & { local?: 'pending' | 'failed' };

export type Row =
  | { kind: 'msg'; key: string; m: ChatMessage; /** show author + time */ head: boolean; /** newest of my sent messages → show Sent/Seen */ receipt: boolean }
  | { kind: 'day'; key: string; at: string }
  | { kind: 'new'; key: string; count: number };

const GROUP_MS = 5 * 60_000;
export const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/**
 * `msgs` is newest-first (the inverted list's order), so a separator that sits ABOVE a day's first message comes
 * AFTER that message in the array. `unread` = how many of Omar's newest messages were unread when the screen opened.
 */
export function buildRows(msgs: ChatMessage[], unread = 0): Row[] {
  let dividerAt = -1;
  for (let i = 0, n = 0; unread > 0 && i < msgs.length; i++) {
    if (msgs[i]!.author === 'omar' && ++n === unread) dividerAt = i;
  }
  const receiptAt = msgs.findIndex((m) => m.author === 'client' && !m.local);
  const out: Row[] = [];
  msgs.forEach((m, i) => {
    const older = msgs[i + 1];
    const newDay = !older || dayKey(older.createdAt) !== dayKey(m.createdAt);
    const head = newDay || i === dividerAt || older!.author !== m.author || Date.parse(m.createdAt) - Date.parse(older!.createdAt) > GROUP_MS;
    out.push({ kind: 'msg', key: m.clientMsgId, m, head, receipt: i === receiptAt });
    if (i === dividerAt) out.push({ kind: 'new', key: 'new', count: unread });
    if (newDay) out.push({ kind: 'day', key: `day-${dayKey(m.createdAt)}`, at: m.createdAt });
  });
  return out;
}

/**
 * Feedback items of a task/milestone/file thread: whatever the client wrote there, plus anything pinned to a file.
 * Local (unsent) messages don't count yet.
 */
export function feedbackStats(msgs: ChatMessage[]) {
  const items = msgs.filter((m) => !m.local && (m.author === 'client' || !!m.pin));
  return { total: items.length, resolved: items.filter((m) => m.resolved).length };
}

/** What the user sees while a send is still in the outbox (or after it failed for good). */
export function localMessage(
  p: Pick<SendMessage, 'body' | 'threadParent' | 'attachments' | 'mentions' | 'pin'> & { projectId: string },
  id: string,
  at: number,
  authorName: string,
  local: 'pending' | 'failed',
): ChatMessage {
  return {
    id,
    projectId: p.projectId,
    threadParent: p.threadParent ?? null,
    author: 'client',
    authorName,
    body: p.body,
    attachments: p.attachments ?? [],
    mentions: p.mentions ?? [],
    reactions: [],
    pin: p.pin,
    resolved: false,
    pinned: false,
    seenByOther: false,
    clientMsgId: id,
    createdAt: new Date(at).toISOString(),
    local,
  };
}
