import type { Activity, Message } from '@vizo/shared';
import type { ActivityPages, MessagePages } from '@/lib/queries';
import { flattenPages, markSeen, patchMessage, prependActivity, toggleReaction, upsertMessage } from './cache';

const at = (min: number) => new Date(Date.UTC(2026, 11, 9, 12, min)).toISOString();
const msg = (n: number, o: Partial<Message> = {}): Message => ({
  id: `msg_${n}`, projectId: 'p', threadParent: null, author: 'omar', authorName: 'Omar', body: `m${n}`, attachments: [],
  mentions: [], reactions: [], resolved: false, pinned: false, seenByOther: false, clientMsgId: `cmid-${String(n).padStart(4, '0')}`,
  createdAt: at(n), ...o,
});
const pages = (...p: Message[][]): MessagePages => ({ pages: p, pageParams: p.map((_, i) => (i ? at(0) : undefined)) });
const ids = (d: MessagePages | undefined) => flattenPages(d).map((m) => m.id);

describe('upsertMessage', () => {
  it('inserts a new message newest-first and leaves older pages alone', () => {
    const d = pages([msg(5), msg(3)], [msg(1)]);
    const next = upsertMessage(d, msg(4))!;
    expect(ids(next)).toEqual(['msg_5', 'msg_4', 'msg_3', 'msg_1']);
    expect(next.pages[1]).toBe(d.pages[1]);
    expect(ids(upsertMessage(d, msg(9)))).toEqual(['msg_9', 'msg_5', 'msg_3', 'msg_1']);
  });

  it('dedupes by id and by clientMsgId (optimistic send, HTTP response and socket echo are one message)', () => {
    const d = pages([msg(5), msg(3)]);
    expect(ids(upsertMessage(d, msg(5, { body: 'edited' })))).toEqual(['msg_5', 'msg_3']);
    // the echo carries the server id, but the same clientMsgId as what we already hold
    const echo = upsertMessage(d, msg(7, { clientMsgId: 'cmid-0003' }))!;
    expect(ids(echo)).toEqual(['msg_5', 'msg_7']);
    expect(flattenPages(echo)).toHaveLength(2);
  });

  it('updates in place and never loses a "seen" receipt (update events always say seenByOther: false)', () => {
    const d = pages([msg(5, { author: 'client', seenByOther: true })]);
    const next = upsertMessage(d, msg(5, { author: 'client', reactions: [{ emoji: '👍', by: ['omar'] }] }))!;
    expect(next.pages[0]![0]).toMatchObject({ seenByOther: true, reactions: [{ emoji: '👍' }] });
  });

  it('does nothing when the thread was never loaded', () => {
    expect(upsertMessage(undefined, msg(1))).toBeUndefined();
  });
});

describe('reactions, receipts, patching', () => {
  it('toggleReaction adds, joins, leaves and drops empty reactions', () => {
    const a = toggleReaction(msg(1), '👍');
    expect(a.reactions).toEqual([{ emoji: '👍', by: ['client'] }]);
    const b = toggleReaction(msg(1, { reactions: [{ emoji: '👍', by: ['omar'] }] }), '👍');
    expect(b.reactions[0]!.by).toEqual(['omar', 'client']);
    expect(toggleReaction(a, '👍').reactions).toEqual([]);
  });

  it('patchMessage / markSeen change only what matches and keep identity otherwise', () => {
    const d = pages([msg(5, { author: 'client' }), msg(4, { author: 'client' }), msg(3, { author: 'omar' })]);
    expect(patchMessage(d, 'nope', (m) => m)).toBe(d);
    expect(patchMessage(d, 'msg_3', (m) => ({ ...m, resolved: true }))!.pages[0]![2]!.resolved).toBe(true);
    const seen = markSeen(d, at(4))!;
    expect(seen.pages[0]!.map((m) => m.seenByOther)).toEqual([false, true, false]); // omar's own message is not "seen by other"
    expect(markSeen(seen, at(4))).toBe(seen);
  });
});

describe('prependActivity', () => {
  const act = (id: string): Activity => ({ id, projectId: 'p', actor: 'omar', type: 'digest', meta: {}, createdAt: at(1) });
  it('prepends once', () => {
    const d: ActivityPages = { pages: [[act('a1')]], pageParams: [undefined] };
    const next = prependActivity(d, act('a2'))!;
    expect(next.pages[0]!.map((a) => a.id)).toEqual(['a2', 'a1']);
    expect(prependActivity(next, act('a2'))).toBe(next);
  });
});
