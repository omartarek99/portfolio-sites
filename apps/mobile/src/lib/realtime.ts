/**
 * Socket.IO → query cache. One socket at a time, for the project the screens on display ask for, only while the
 * app is in the foreground. The server joins it to its project room; payloads have the REST shapes, so they are
 * validated and patched straight into the caches (messages, tasks, activity). While the socket is down, open
 * conversations poll their newest page every 15 s (`useLivePoll`, features/chat/livePoll.ts). Demo mode never opens a socket.
 *
 *   useRealtime(projectId)        // any screen of a project (refcounted; the latest mounted project wins)
 *   useSocketStatus()             // 'off' | 'connecting' | 'live'
 *   useTyping(threadKey)          // Omar is typing in that thread
 *   emitTyping(threadKey, on)     // throttled
 */
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, type NativeEventSubscription } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { Activity, Message, Task, threadKey, type ClientEvents, type ServerEvents } from '@vizo/shared';
// Side effect: registers the 'chat.send' outbox handler, so messages queued before a restart flush without opening Chat.
import '@/features/chat/send';
import { markSeen, patchMessage, patchTasks, prependActivity, upsertMessage } from '@/features/chat/cache';
import { isDemo } from './api';
import { qk, type ActivityPages, type MessagePages } from './queries';
import { queryClient } from './queryClient';
import { getToken, session } from './session';

// Same literal as api.ts so Metro inlines it.
const API_URL = process.env.EXPO_PUBLIC_API_URL;
const TYPING_TTL = 6_000; // drop a "typing" that never got its "off" (app killed, network gone)
const TYPING_EVERY = 3_000;

/* ─────────────── tiny external stores ─────────────── */

export type SocketStatus = 'off' | 'connecting' | 'live';
let status: SocketStatus = 'off';
const statusSubs = new Set<() => void>();
const setStatus = (s: SocketStatus) => {
  if (s === status) return;
  status = s;
  statusSubs.forEach((f) => f());
};
const subStatus = (f: () => void) => (statusSubs.add(f), () => void statusSubs.delete(f));
export const useSocketStatus = () => useSyncExternalStore(subStatus, () => status, () => status);

/** threadKey → expiry (epoch ms) of Omar's typing indicator */
const typing = new Map<string, ReturnType<typeof setTimeout>>();
const typingSubs = new Set<() => void>();
const typingChanged = () => typingSubs.forEach((f) => f());
function setTyping(key: string, on: boolean) {
  clearTimeout(typing.get(key));
  if (on) typing.set(key, setTimeout(() => setTyping(key, false), TYPING_TTL));
  else if (!typing.delete(key)) return;
  typingChanged();
}
const subTyping = (f: () => void) => (typingSubs.add(f), () => void typingSubs.delete(f));
export const useTyping = (key: string) => useSyncExternalStore(subTyping, () => typing.has(key), () => false);

/**
 * At most one `on` per thread every `every` ms (the server drops > 20 / 10 s); `off` only after an `on`, at once.
 * Exported for the test.
 */
export function typingEmitter(send: (p: { threadKey: string; on: boolean }) => void, now = Date.now, every = TYPING_EVERY) {
  const last = new Map<string, number>();
  return (key: string, on: boolean) => {
    const prev = last.get(key);
    if (on) {
      const t = now();
      if (prev !== undefined && t - prev < every) return;
      last.set(key, t);
      send({ threadKey: key, on: true });
    } else if (prev !== undefined) {
      last.delete(key);
      send({ threadKey: key, on: false });
    }
  };
}

/* ─────────────── connection ─────────────── */

type Sock = Socket<ServerEvents, ClientEvents>;
let sock: Sock | null = null;
let sockPid: string | null = null;
/** projects asked for by mounted screens, latest last */
const held: string[] = [];
let appSub: NativeEventSubscription | null = null;
let appActive = true;

export const emitTyping = typingEmitter((p) => {
  if (sock?.connected) sock.emit('typing', p);
});

const msgKey = (pid: string, key: string) => ['p', pid, 'messages', key] as const;

function onMessage(pid: string, raw: unknown, isNew: boolean) {
  const r = Message.safeParse(raw);
  if (!r.success || r.data.projectId !== pid) return;
  const m = r.data;
  const key = msgKey(pid, threadKey(m.threadParent));
  // an update for a message we never loaded must not be inserted out of place (it would corrupt the page cursor)
  queryClient.setQueryData<MessagePages>(key, (d) => (isNew ? upsertMessage(d, m) : patchMessage(d, m.id, (x) => ({ ...m, seenByOther: x.seenByOther || m.seenByOther }))));
  if (isNew && m.author === 'omar') {
    setTyping(threadKey(m.threadParent), false);
    void queryClient.invalidateQueries({ queryKey: qk.overview(pid) }); // unread badge
  }
}

function connect(pid: string) {
  const s: Sock = io(API_URL!, {
    path: '/socket.io',
    transports: ['websocket'],
    // read on every (re)connect, so a re-linked project picks up its new token
    auth: (cb) => void getToken(pid).then((token) => cb({ token }), () => cb({ token: null })),
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 30_000,
    randomizationFactor: 0.5,
  });
  let once = false;
  setStatus('connecting');
  s.on('connect', () => {
    setStatus('live');
    // after a gap, refetch what is on screen (events were missed); the first connect uses the fresh cache
    if (once) void queryClient.invalidateQueries({ queryKey: qk.project(pid) });
    once = true;
  });
  s.on('disconnect', (reason) => {
    setStatus('connecting');
    if (reason === 'io server disconnect') s.connect(); // token expired/revoked → the next handshake says so
  });
  s.on('connect_error', (e) => {
    if (e.message !== 'unauthorized') return setStatus('connecting'); // socket.io retries with backoff
    // same as the HTTP 401 handler: the token is dead, keep the project so the UI can ask to re-link
    s.disconnect();
    setStatus('off');
    void session.dropToken(pid);
  });
  s.on('message:new', (m) => onMessage(pid, m, true));
  s.on('message:update', (m) => onMessage(pid, m, false));
  s.on('seen', (p) => {
    if (typeof p?.threadKey !== 'string' || typeof p.upTo !== 'string') return;
    queryClient.setQueryData<MessagePages>(msgKey(pid, p.threadKey), (d) => markSeen(d, p.upTo));
  });
  s.on('typing', (p) => {
    if (p?.role === 'omar' && typeof p.threadKey === 'string') setTyping(p.threadKey, !!p.on);
  });
  s.on('task:update', (raw) => {
    const r = Task.safeParse(raw);
    if (!r.success || r.data.projectId !== pid) return;
    queryClient.setQueryData<Task[]>(qk.tasks(pid), (d) => patchTasks(d, r.data));
    void queryClient.invalidateQueries({ queryKey: qk.overview(pid) });
  });
  s.on('activity:new', (raw) => {
    const r = Activity.safeParse(raw);
    if (!r.success || r.data.projectId !== pid) return;
    for (const key of [qk.activity(pid), qk.activity(pid, r.data.type)]) {
      queryClient.setQueryData<ActivityPages>(key, (d) => prependActivity(d, r.data));
    }
  });
  return s;
}

function sync() {
  const pid = !isDemo && appActive ? (held[held.length - 1] ?? null) : null;
  if (pid === sockPid) return;
  if (sock) {
    sock.removeAllListeners();
    sock.disconnect();
  }
  sock = null;
  sockPid = pid;
  setStatus('off');
  [...typing.keys()].forEach((k) => setTyping(k, false));
  if (pid) sock = connect(pid);
}

function retain(pid: string) {
  if (!appSub) {
    appActive = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
    appSub = AppState.addEventListener('change', (st) => {
      appActive = st === 'active';
      sync();
    });
  }
  held.push(pid);
  sync();
  return () => {
    held.splice(held.lastIndexOf(pid), 1);
    sync();
  };
}

/** Keep the live connection for `projectId` while the calling screen is mounted. */
export function useRealtime(projectId: string | null | undefined): void {
  useEffect(() => (projectId ? retain(projectId) : undefined), [projectId]);
}
