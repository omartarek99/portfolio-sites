/**
 * A conversation (the #general channel or a feedback/reply thread): inverted list of 50-message pages, pending and
 * failed sends merged in from the outbox, reactions/resolve with optimistic cache patches, mark-as-read while
 * focused at the newest message, typing indicator, composer. Used by ChatScreen and ThreadScreen.
 */
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, StyleSheet, View, Text as RNText, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { ApiError, QUICK_REACTIONS, radii, space, threadKey, type FileRef, type ProjectOverview, type ThreadRef } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { useApi } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { openExternal } from '@/lib/links';
import { outbox, useOutbox, useOutboxFailed } from '@/lib/outbox';
import { qk, useFiles, useMessages, type MessagePages } from '@/lib/queries';
import { useRealtime, useTyping } from '@/lib/realtime';
import { useLivePoll } from './livePoll';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { ErrorState, EmptyState, Icon, OfflineBanner, Sheet, Skeleton, Text, Touchable, toast } from '@/ui';
import { flattenPages, patchMessage, toggleReaction } from './cache';
import { Composer } from './Composer';
import { mentionRoles, plainText } from './format';
import { Formatted, MessageRow, RowCtx, type RowActions } from './MessageRow';
import { buildRows, localMessage, type ChatMessage, type Row } from './model';
import { enqueueMessage, parsePayload, retryFailed, SEND_KIND } from './send';

/** The picker's extra choices (QUICK_REACTIONS come first). */
const MORE_EMOJI = ['😀', '😂', '😍', '🙏', '👏', '🔥', '🎉', '💯', '🤔', '😮', '😢', '👌', '💪', '✨', '🚀', '⭐', '☕', '🍰'] as const;
const BOTTOM = 64; // px from the newest message that still counts as "at the bottom"

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    root: { flex: 1 },
    list: { paddingVertical: space.md },
    skel: { padding: space.gutter, gap: space.lg },
    typing: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.gutter, paddingTop: space.sm },
    edge: { alignItems: 'center', paddingVertical: space.lg },
    pinned: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.gutter, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border, backgroundColor: c.surface },
    pinnedText: { flex: 1, paddingVertical: space.sm },
    jump: { position: 'absolute', end: space.lg, bottom: space.md, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, borderWidth: 1, borderColor: c.borderStrong, elevation: 4 },
    emojis: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    emoji: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radii.btn, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    emojiOn: { borderColor: c.accent },
    action: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.sm },
    pinItem: { gap: 4, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
  });

export interface ConversationProps {
  projectId: string;
  thread: ThreadRef | null;
  /** Omar's messages that were unread when the screen opened → "N new" divider */
  unread?: number;
  /** task / milestone / file thread: resolve actions + resolved marks */
  feedback?: boolean;
  quickReplies?: boolean;
  /** #general: show the pinned-messages bar */
  showPinned?: boolean;
  /** extra content above the list (thread summary…) */
  top?: ReactNode;
  emptyTitle: string;
  emptyBody?: string;
}

const errKey = (e: unknown) =>
  e instanceof ApiError && e.code === 'offline'
    ? 'common:errors.network'
    : e instanceof ApiError && e.code === 'rate_limited'
      ? 'common:errors.rateLimited'
      : 'common:errors.generic';

export function Conversation({ projectId: pid, thread, unread = 0, feedback = false, quickReplies, showPinned, top, emptyTitle, emptyBody }: ConversationProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation(['chat', 'common']);
  const fmt = useFmt();
  const api = useApi();
  const qc = useQueryClient();
  const router = useRouter();
  const focused = useIsFocused();
  const tk = threadKey(thread);
  const key = useMemo(() => qk.messages(pid, thread), [pid, tk]); // eslint-disable-line react-hooks/exhaustive-deps -- tk identifies the thread

  useRealtime(pid);
  useLivePoll(pid, thread);
  const q = useMessages(pid, thread);
  const files = useFiles(pid).data;
  const jobs = useOutbox(SEND_KIND);
  const failed = useOutboxFailed(SEND_KIND);
  const typing = useTyping(tk);

  /* ── data → rows ── */
  const server = useMemo(() => flattenPages(q.data as MessagePages | undefined), [q.data]);
  const locals = useMemo(() => {
    const ours = (p: unknown) => {
      const v = parsePayload(p);
      return v && v.projectId === pid && threadKey(v.threadParent) === tk ? v : null;
    };
    const out: ChatMessage[] = [];
    for (const f of failed) {
      const p = ours(f.payload);
      if (p) out.push(localMessage(p, f.id, f.at, '', 'failed'));
    }
    for (const j of jobs) {
      const p = ours(j.payload);
      if (p) out.push(localMessage(p, j.id, j.createdAt, '', 'pending'));
    }
    return out.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }, [jobs, failed, pid, tk]);
  const msgs = useMemo(() => {
    if (!locals.length) return server as ChatMessage[];
    const sent = new Set(server.map((m) => m.clientMsgId));
    return [...locals.filter((l) => !sent.has(l.id)), ...server];
  }, [locals, server]);
  const rows = useMemo(() => buildRows(msgs, unread), [msgs, unread]);
  const pinned = useMemo(() => (showPinned ? server.filter((m) => m.pinned) : []), [server, showPinned]);

  /* ── attachments: a message only carries keys; the signed URLs live in the project's file list ── */
  // ponytail: matched by name+size+type (FileItem has no `key`); ask the API to add `fileId` to FileRef if collisions appear
  const byRef = useMemo(() => {
    const m = new Map<string, NonNullable<typeof files>[number]>();
    for (const f of files ?? []) if (!m.has(`${f.name}|${f.size}|${f.type}`)) m.set(`${f.name}|${f.size}|${f.type}`, f);
    return m;
  }, [files]);

  /* ── actions (stable for memoised rows) ── */
  const patch = useCallback(
    (id: string, f: Parameters<typeof patchMessage>[2]) => qc.setQueryData<MessagePages>(key, (d) => patchMessage(d, id, f)),
    [qc, key],
  );
  const [sheet, setSheet] = useState<{ kind: 'actions' | 'picker'; m: ChatMessage } | null>(null);
  const [pinnedOpen, setPinnedOpen] = useState(false);

  const react = useCallback(
    async (m: ChatMessage, emoji: string) => {
      if (m.local) return;
      haptics.tap();
      patch(m.id, (x) => toggleReaction(x, emoji));
      try {
        const next = await api.react(pid, m.id, emoji);
        patch(m.id, (x) => ({ ...next, seenByOther: x.seenByOther || next.seenByOther }));
      } catch (e) {
        patch(m.id, (x) => toggleReaction(x, emoji));
        toast.show(t(errKey(e)), { tone: 'error' });
      }
    },
    [api, pid, patch, t],
  );

  const resolve = useCallback(
    async (m: ChatMessage) => {
      const to = !m.resolved;
      patch(m.id, (x) => ({ ...x, resolved: to }));
      try {
        const next = await api.setResolved(pid, m.id, to);
        patch(m.id, (x) => ({ ...next, seenByOther: x.seenByOther || next.seenByOther }));
        haptics.success();
      } catch (e) {
        patch(m.id, (x) => ({ ...x, resolved: !to }));
        toast.show(t(errKey(e)), { tone: 'error' });
      }
    },
    [api, pid, patch, t],
  );

  const actions = useMemo<RowActions>(
    () => ({
      projectId: pid,
      feedback,
      fileFor: (r: FileRef) => byRef.get(`${r.name}|${r.size}|${r.type}`),
      onActions: (m) => setSheet({ kind: 'actions', m }),
      onPicker: (m) => setSheet({ kind: 'picker', m }),
      onReact: (m, e) => void react(m, e),
      onOpenFile: (r) => {
        const f = byRef.get(`${r.name}|${r.size}|${r.type}`);
        if (!f) return toast.show(t('chat:attachment.unavailable'));
        if (f.type.startsWith('image/') || f.type.startsWith('video/')) return router.push(routes.file(pid, f.id));
        void openExternal(f.url).then((ok) => ok || toast.show(t('chat:attachment.openFailed'), { tone: 'error' }));
      },
      onOpenPin: (fileId) => router.push(routes.file(pid, fileId)),
      onRetry: (id) => {
        const f = failed.find((x) => x.id === id);
        if (f) void retryFailed(f);
      },
      onDismiss: (id) => outbox.dismissFailed(id),
    }),
    [pid, feedback, byRef, react, router, t, failed],
  );

  const list = useRef<FlashListRef<Row>>(null);
  const send = useCallback(
    (body: string, attachments: FileRef[]) => {
      void enqueueMessage({ projectId: pid, body, threadParent: thread, attachments, mentions: mentionRoles(body) }).catch(() =>
        toast.show(t('common:errors.generic'), { tone: 'error' }),
      );
      list.current?.scrollToOffset({ offset: 0, animated: true });
    },
    [pid, tk, t], // eslint-disable-line react-hooks/exhaustive-deps -- tk identifies the thread
  );

  /* ── scroll position, mark as read ── */
  const [atBottom, setAtBottom] = useState(true);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const b = e.nativeEvent.contentOffset.y < BOTTOM; // inverted: offset 0 = newest
    setAtBottom((was) => (was === b ? was : b));
  }, []);
  const marked = useRef<string | null>(null);
  const newest = server[0];
  useEffect(() => {
    if (!focused || !atBottom || !newest || newest.author !== 'omar' || marked.current === newest.id) return;
    marked.current = newest.id;
    api.markRead(pid, thread ? { threadKind: thread.kind, threadId: thread.id } : undefined).then(
      () => {
        if (!thread) {
          qc.setQueryData<ProjectOverview>(qk.overview(pid), (o) => o && { ...o, project: { ...o.project, unread: { ...o.project.unread, chat: 0 } } });
        }
      },
      () => (marked.current = null), // try again next time
    );
  }, [focused, atBottom, newest, api, pid, thread, qc]);

  const loadOlder = useCallback(() => {
    if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
  }, [q]);

  const renderItem = useCallback(({ item }: { item: Row }) => <MessageRow row={item} />, []);

  /* ── render ── */
  let body: ReactNode;
  if (q.isPending && q.fetchStatus === 'paused') {
    // offline and nothing cached yet: the query resumes on reconnect
    body = <EmptyState icon="wifi-off" title={t('common:state.offline')} style={{ flex: 1, justifyContent: 'center' }} />;
  } else if (q.isPending) {
    body = (
      <View style={s.skel} accessibilityState={{ busy: true }} accessibilityLabel={t('common:state.loading')}>
        {[0.6, 0.4, 0.7, 0.5].map((w, i) => (
          <View key={i} style={{ alignItems: i % 2 ? 'flex-end' : 'flex-start' }}>
            <Skeleton width={`${w * 100}%`} height={44} radius={18} />
          </View>
        ))}
      </View>
    );
  } else if (q.isError && !q.data) {
    body = <ErrorState onRetry={() => void q.refetch()} />;
  } else if (!msgs.length) {
    body = <EmptyState icon="message" title={emptyTitle} body={emptyBody} style={{ flex: 1, justifyContent: 'center' }} />;
  } else {
    body = (
      <FlashList
        ref={list}
        data={rows}
        renderItem={renderItem}
        keyExtractor={(r) => r.key}
        getItemType={(r) => r.kind}
        inverted
        // new messages land at index 0 = the bottom; older pages append at the far end, nothing to anchor
        maintainVisibleContentPosition={{ disabled: true }}
        onEndReached={loadOlder}
        onEndReachedThreshold={0.5}
        onScroll={onScroll}
        scrollEventThrottle={100}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={s.list}
        accessibilityRole="list"
        ListHeaderComponent={
          typing ? (
            <View style={s.typing} accessibilityLiveRegion="polite">
              <Icon name="edit" size={14} color={c.muted} />
              <Text variant="xs" muted>
                {t('chat:typing')}
              </Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          <View style={s.edge}>
            <Text variant="xs" muted>
              {q.isFetchingNextPage ? t('chat:loadingOlder') : q.hasNextPage ? ' ' : t('chat:start')}
            </Text>
          </View>
        }
      />
    );
  }

  const sel = sheet?.m;
  return (
    <KeyboardAvoidingView behavior="padding" style={s.root}>
      <OfflineBanner />
      {pinned.length ? (
        <Touchable onPress={() => setPinnedOpen(true)} accessibilityLabel={t('chat:pinned.open', { count: pinned.length, n: fmt.num(pinned.length) })} style={s.pinned}>
          <Icon name="pin" size={16} color={c.accent} />
          <View style={s.pinnedText}>
            <Text variant="xs" muted>
              {t('chat:pinned.count', { count: pinned.length, n: fmt.num(pinned.length) })}
            </Text>
            <Text variant="small" numberOfLines={1}>
              {plainText(pinned[0]!.body)}
            </Text>
          </View>
          <Icon name="chevron-down" size={18} color={c.muted} />
        </Touchable>
      ) : null}
      {top}
      <RowCtx.Provider value={actions}>
        <View style={{ flex: 1 }}>
          {body}
          {!atBottom && msgs.length ? (
            <Touchable onPress={() => list.current?.scrollToOffset({ offset: 0, animated: true })} accessibilityLabel={t('chat:jumpLatest')} style={s.jump}>
              <Icon name="chevron-down" size={22} color={c.fg} />
            </Touchable>
          ) : null}
        </View>
      </RowCtx.Provider>
      <Composer projectId={pid} threadKey={tk} onSend={send} quickReplies={quickReplies} />

      <Sheet visible={sheet?.kind === 'actions'} onClose={() => setSheet(null)} title={t('chat:actions.title')}>
        {sel ? (
          <>
            <View style={s.emojis}>
              {QUICK_REACTIONS.map((e) => {
                const on = !!sel.reactions.find((r) => r.emoji === e)?.by.includes('client');
                return (
                  <Touchable
                    key={e}
                    onPress={() => (setSheet(null), void react(sel, e))}
                    accessibilityLabel={t(on ? 'chat:reactions.remove' : 'chat:reactions.react', { emoji: e })}
                    accessibilityState={{ selected: on }}
                    style={[s.emoji, on && s.emojiOn]}
                  >
                    <RNText style={{ fontSize: 22 }}>{e}</RNText>
                  </Touchable>
                );
              })}
              <Touchable onPress={() => setSheet({ kind: 'picker', m: sel })} accessibilityLabel={t('chat:reactions.more')} style={s.emoji}>
                <Icon name="plus" size={20} color={c.fg} />
              </Touchable>
            </View>
            {!thread ? (
              <SheetAction icon="message" label={t('chat:actions.reply')} onPress={() => (setSheet(null), router.push(routes.thread(pid, 'message', sel.id)))} />
            ) : null}
            <SheetAction
              icon="copy"
              label={t('common:actions.copy')}
              onPress={() => {
                setSheet(null);
                Clipboard.setStringAsync(plainText(sel.body)).then(
                  () => toast.show(t('common:actions.copied'), { tone: 'success' }),
                  () => toast.show(t('common:errors.generic'), { tone: 'error' }),
                );
              }}
            />
            {feedback ? (
              <SheetAction
                icon={sel.resolved ? 'refresh' : 'check-circle'}
                label={t(sel.resolved ? 'chat:actions.reopen' : 'chat:actions.resolve')}
                onPress={() => (setSheet(null), void resolve(sel))}
              />
            ) : null}
          </>
        ) : null}
      </Sheet>

      <Sheet visible={sheet?.kind === 'picker'} onClose={() => setSheet(null)} title={t('chat:reactions.pickerTitle')}>
        <View style={s.emojis}>
          {[...QUICK_REACTIONS, ...MORE_EMOJI].map((e) => (
            <Touchable key={e} onPress={() => (setSheet(null), sel && void react(sel, e))} accessibilityLabel={t('chat:reactions.react', { emoji: e })} style={s.emoji}>
              <RNText style={{ fontSize: 22 }}>{e}</RNText>
            </Touchable>
          ))}
        </View>
      </Sheet>

      <Sheet visible={pinnedOpen} onClose={() => setPinnedOpen(false)} title={t('chat:pinned.title')}>
        {pinned.map((m) => (
          <View key={m.id} style={s.pinItem}>
            <Text variant="xs" muted>
              {`${m.author === 'client' ? t('chat:you') : m.authorName} · ${fmt.date(m.createdAt)}`}
            </Text>
            <Formatted body={m.body} mine={false} />
          </View>
        ))}
      </Sheet>
    </KeyboardAvoidingView>
  );
}

function SheetAction({ icon, label, onPress }: { icon: 'message' | 'copy' | 'refresh' | 'check-circle'; label: string; onPress: () => void }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  return (
    <Touchable onPress={onPress} accessibilityLabel={label} style={s.action}>
      <Icon name={icon} size={20} color={c.fg} />
      <Text variant="body">{label}</Text>
    </Touchable>
  );
}
