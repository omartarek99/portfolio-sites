/**
 * Push notifications — Android / FCM through expo-notifications.
 *
 * Every entry point is guarded: Expo Go (SDK 53+ dropped remote push), web and a missing native module all resolve to
 * 'unavailable' / a no-op, nothing here throws, and a device token is never logged.
 *
 *  - ensurePushPermission()   ask (POST_NOTIFICATIONS on Android 13+), after creating the channels
 *  - registerDevice(id)       native FCM token → api.registerDevice for one project (deduped per launch)
 *  - bootPush(host)           foreground rules, tap → deep link (allow-listed), token refresh, re-register on foreground
 *  - clearProjectNotifications(id)   drop that project's shown notifications + badge once the user has seen it
 *
 * The expo-notifications module is loaded lazily so it never costs cold-start time.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import i18next from 'i18next';
import { AppState, Platform } from 'react-native';
import type { Href } from 'expo-router';
import type { Notification, NotificationResponse } from 'expo-notifications';
import { THREAD_KINDS } from '@vizo/shared';
import { getApi } from './api';
import { currentLang } from './prefs';
import { routes } from './routes';
import { session, useSession } from './session';

type Notifications = typeof import('expo-notifications');

export type PushPermission = 'granted' | 'denied' | 'unavailable';
export type PushStatus = PushPermission | 'undetermined';

const supported = () => Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

let loading: Promise<Notifications | null> | undefined;
const load = () => (loading ??= supported() ? import('expo-notifications').catch(() => null) : Promise.resolve(null));

/* ─────────────── channels & permission ─────────────── */

const CHANNEL = { updates: 'updates', digest: 'digest' } as const;

/** Idempotent. Android 13+ only shows the permission prompt once a channel exists, so this runs before asking. */
async function ensureChannels(N: Notifications) {
  await Promise.all([
    N.setNotificationChannelAsync(CHANNEL.updates, {
      name: i18next.t('projects:push.channelUpdates'),
      description: i18next.t('projects:push.channelUpdatesDesc'),
      importance: N.AndroidImportance.HIGH,
      lightColor: '#2e5bff',
    }),
    N.setNotificationChannelAsync(CHANNEL.digest, {
      name: i18next.t('projects:push.channelDigest'),
      description: i18next.t('projects:push.channelDigestDesc'),
      importance: N.AndroidImportance.LOW,
    }),
  ]);
}

/** Current state without prompting. 'undetermined' = we may still ask. */
export async function pushStatus(): Promise<PushStatus> {
  const N = await load();
  if (!N) return 'unavailable';
  try {
    const p = await N.getPermissionsAsync();
    return p.granted ? 'granted' : p.status === 'undetermined' ? 'undetermined' : 'denied';
  } catch {
    return 'unavailable';
  }
}

/** Ask for notification permission (no-op prompt if already decided). When granted, every linked project gets this device. */
export async function ensurePushPermission(): Promise<PushPermission> {
  const N = await load();
  if (!N) return 'unavailable';
  try {
    await ensureChannels(N);
    let p = await N.getPermissionsAsync();
    if (!p.granted && p.canAskAgain) p = await N.requestPermissionsAsync();
    if (!p.granted) return 'denied';
    void registerAll();
    return 'granted';
  } catch {
    return 'unavailable';
  }
}

/* ─────────────── device registration ─────────────── */

/** `${token}|${lang}` last sent per project in this launch → launch / foreground / token-refresh calls are cheap no-ops. */
const sent = new Map<string, string>();

/** Register this device's FCM token for one project, if notifications are already allowed. Never throws, never prompts. */
export async function registerDevice(projectId: string): Promise<boolean> {
  const N = await load();
  if (!N) return false;
  try {
    if (!(await N.getPermissionsAsync()).granted) return false;
    const { type, data } = await N.getDevicePushTokenAsync();
    if (type !== 'android' || typeof data !== 'string') return false;
    const locale = currentLang();
    const stamp = `${data}|${locale}`;
    if (sent.get(projectId) !== stamp) {
      await getApi().registerDevice({ token: data, projectId, locale, platform: 'android' });
      sent.set(projectId, stamp);
    }
    return true;
  } catch {
    return false; // no google-services.json (emulator/dev), offline, 401 … the next launch / foreground retries
  }
}

export async function registerAll(): Promise<void> {
  for (const p of useSession.getState().projects) await registerDevice(p.id);
}

/* ─────────────── deep links ─────────────── */

export interface PushTarget {
  /** navigate in order: the Projects tab first so Back from a detail screen lands there */
  routes: Href[];
  /** expo-router pathname of the final screen (to tell "already looking at it") */
  at: string;
  /** set when the path names a project (it is made active); undefined = the active one */
  projectId?: string;
}

const rx = (s: string) => new RegExp(`^${s}/?$`);
const ID = '([A-Za-z0-9_-]{1,64})'; // same shape the API accepts for ids
const TAB = '(tasks|chat|files|activity)';
const R = {
  project: rx(`/project/${ID}`),
  tab: rx(`/project/${ID}/${TAB}`),
  task: rx(`/project/${ID}/task/${ID}`),
  thread: rx(`/project/${ID}/thread/(${THREAD_KINDS.join('|')})/${ID}`),
  file: rx(`/project/${ID}/file/${ID}`),
  local: rx(`/(?:\\(tabs\\)/)?projects(?:/${TAB})?`),
};

const tabHref = (tab?: string): Href =>
  tab === 'tasks' ? routes.tasks() : tab === 'chat' ? routes.chat() : tab === 'files' ? routes.files() : tab === 'activity' ? routes.activity() : routes.project();
const tabTarget = (tab: string | undefined, projectId?: string): PushTarget => ({ routes: [tabHref(tab)], at: tab ? `/projects/${tab}` : '/projects', projectId });
const detail = (projectId: string, at: string, href: Href): PushTarget => ({ routes: [routes.project(), href], at, projectId });

/**
 * A push payload carries an app path (`data.path`, or `data.link` as the API sends it). It is only followed when it is
 * EXACTLY one of our in-app project routes for a project linked on this device — never a URL, never a query, never anything else.
 */
export function resolvePushTarget(raw: unknown, linked: readonly string[]): PushTarget | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  const ok = (id?: string): id is string => !!id && linked.includes(id);
  let m = R.local.exec(raw);
  if (m) return tabTarget(m[1]);
  if ((m = R.project.exec(raw))) return ok(m[1]) ? tabTarget(undefined, m[1]) : null;
  if ((m = R.tab.exec(raw))) return ok(m[1]) ? tabTarget(m[2], m[1]) : null;
  if ((m = R.task.exec(raw))) return ok(m[1]) ? detail(m[1], `/project/${m[1]}/task/${m[2]}`, routes.task(m[1], m[2]!)) : null;
  if ((m = R.thread.exec(raw))) {
    const kind = m[2] as (typeof THREAD_KINDS)[number];
    return ok(m[1]) ? detail(m[1], `/project/${m[1]}/thread/${kind}/${m[3]}`, routes.thread(m[1], kind, m[3]!)) : null;
  }
  if ((m = R.file.exec(raw))) return ok(m[1]) ? detail(m[1], `/project/${m[1]}/file/${m[2]}`, routes.file(m[1], m[2]!)) : null;
  return null;
}

const targetOf = (n: Notification) => {
  const d = n.request.content.data as Record<string, unknown> | null | undefined;
  return resolvePushTarget(d?.path ?? d?.link, useSession.getState().projects.map((p) => p.id));
};

/** Foreground rule: a notification for the screen the user is already on would only be noise. */
export const isViewing = (t: PushTarget, pathname: string, activeId: string | null) => t.at === pathname && (t.projectId ?? activeId) === activeId;

/* ─────────────── boot ─────────────── */

export interface PushHost {
  /** navigate to an href (router.navigate) — only called once the root navigator is mounted */
  go(href: Href): void;
  /** current pathname, for the foreground rule */
  where(): string;
}

let refs = 0;
let stop: (() => void) | undefined;
let lastRouted = '';

function open(N: Notifications, r: NotificationResponse, host: PushHost) {
  const id = r.notification.request.identifier;
  if (id === lastRouted) return; // the launching tap can be delivered twice (cold-start query + live listener)
  lastRouted = id;
  const t = targetOf(r.notification);
  if (!t) return;
  if (t.projectId) session.setActive(t.projectId);
  t.routes.forEach((h) => host.go(h));
  void N.clearLastNotificationResponseAsync().catch(() => {});
}

async function start(host: PushHost): Promise<() => void> {
  const N = await load();
  if (!N) return () => {};
  const subs: { remove(): void }[] = [];
  try {
    N.setNotificationHandler({
      handleNotification: async (n) => {
        const t = targetOf(n);
        const here = !!t && isViewing(t, host.where(), useSession.getState().activeId);
        return { shouldShowBanner: !here, shouldShowList: !here, shouldPlaySound: false, shouldSetBadge: false };
      },
    });
    await ensureChannels(N);
    subs.push(
      N.addNotificationResponseReceivedListener((r) => open(N, r, host)),
      N.addPushTokenListener(() => void registerAll()),
      AppState.addEventListener('change', (s) => s === 'active' && void registerAll()),
    );
    const launch = await N.getLastNotificationResponseAsync(); // the tap that started the app
    if (launch) open(N, launch, host);
    void registerAll();
  } catch {
    /* push is a nicety — the app works without it */
  }
  return () => {
    subs.forEach((s) => s.remove());
    N.setNotificationHandler(null);
  };
}

/** Idempotent + ref-counted: mount from several places, one set of listeners. Returns the release function. */
export function bootPush(host: PushHost): () => void {
  if (!supported()) return () => {};
  if (refs++ === 0) {
    const started = start(host);
    stop = () => void started.then((off) => off());
  }
  return () => {
    if (--refs === 0) stop?.();
  };
}

/** Remove a project's notifications from the shade (and the launcher badge) once the user is looking at it. */
export async function clearProjectNotifications(projectId: string): Promise<void> {
  const N = await load();
  if (!N) return;
  try {
    const shown = await N.getPresentedNotificationsAsync();
    const mine = shown.filter((n) => n.request.content.data?.projectId === projectId);
    await Promise.all(mine.map((n) => N.dismissNotificationAsync(n.request.identifier)));
    await N.setBadgeCountAsync(Math.max(0, shown.length - mine.length));
  } catch {
    /* best effort */
  }
}
