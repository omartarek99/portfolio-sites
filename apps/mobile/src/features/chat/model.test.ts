import { buildRows, feedbackStats, localMessage, type ChatMessage } from './model';

const day = (d: number, min = 0) => new Date(Date.UTC(2026, 11, d, 12, 10 + min)).toISOString();
const m = (n: number, author: 'omar' | 'client', createdAt: string, o: Partial<ChatMessage> = {}): ChatMessage => ({
  id: `msg_${n}`, projectId: 'p', threadParent: null, author, authorName: author, body: `m${n}`, attachments: [], mentions: [],
  reactions: [], resolved: false, pinned: false, seenByOther: false, clientMsgId: `cmid-${String(n).padStart(4, '0')}`, createdAt, ...o,
});
const shape = (rows: ReturnType<typeof buildRows>) => rows.map((r) => (r.kind === 'msg' ? r.m.id : r.kind));

describe('buildRows (newest first, for an inverted list)', () => {
  // oldest → newest: 1(omar) 2(omar, 1 min later) 3(client) | next day: 4(omar) 5(omar)
  const msgs = [m(5, 'omar', day(10, 2)), m(4, 'omar', day(10)), m(3, 'client', day(9, 9)), m(2, 'omar', day(9, 1)), m(1, 'omar', day(9))];

  it('puts each day label after (= above) that day\'s oldest message', () => {
    expect(shape(buildRows(msgs))).toEqual(['msg_5', 'msg_4', 'day', 'msg_3', 'msg_2', 'msg_1', 'day']);
  });

  it('shows author + time only where a group starts (new author, new day, or a gap over 5 minutes)', () => {
    const rows = buildRows(msgs).filter((r) => r.kind === 'msg');
    expect(rows.map((r) => r.kind === 'msg' && [r.m.id, r.head])).toEqual([
      ['msg_5', false], ['msg_4', true], ['msg_3', true], ['msg_2', false], ['msg_1', true],
    ]);
  });

  it('puts the "N new" divider above the N-th newest message from Omar and counts only loaded messages', () => {
    expect(shape(buildRows(msgs, 2))).toEqual(['msg_5', 'msg_4', 'new', 'day', 'msg_3', 'msg_2', 'msg_1', 'day']);
    expect(shape(buildRows(msgs, 3))).toEqual(['msg_5', 'msg_4', 'day', 'msg_3', 'msg_2', 'new', 'msg_1', 'day']);
    expect(shape(buildRows(msgs, 9))).toEqual(shape(buildRows(msgs))); // more unread than loaded → no divider
  });

  it('flags the receipt on my newest sent message only, never on local ones', () => {
    const list = [m(9, 'client', day(10, 5), { local: 'pending' }), m(8, 'client', day(10, 4)), m(7, 'client', day(10, 3))];
    const flags = buildRows(list).flatMap((r) => (r.kind === 'msg' ? [[r.m.id, r.receipt]] : []));
    expect(flags).toEqual([['msg_9', false], ['msg_8', true], ['msg_7', false]]);
  });
});

describe('feedbackStats / localMessage', () => {
  it('counts what the client wrote (or anything pinned) as feedback and what is resolved', () => {
    const list = [
      m(1, 'client', day(9), { resolved: true }),
      m(2, 'omar', day(9, 1)), // a reply, not feedback
      m(3, 'client', day(9, 2)),
      m(4, 'omar', day(9, 3), { pin: { fileId: 'f', n: 1 }, resolved: true }),
      m(5, 'client', day(9, 4), { local: 'pending' }), // not sent yet
    ];
    expect(feedbackStats(list)).toEqual({ total: 3, resolved: 2 });
  });

  it('builds a pending message that keeps the same key as the real one', () => {
    const l = localMessage({ projectId: 'p', body: 'hi', threadParent: null, attachments: [], mentions: [] }, 'job-12345678', Date.UTC(2026, 11, 9), 'You', 'pending');
    expect(l).toMatchObject({ clientMsgId: 'job-12345678', author: 'client', local: 'pending', createdAt: '2026-12-09T00:00:00.000Z' });
  });
});
