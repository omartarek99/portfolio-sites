/**
 * File viewer with pinned feedback. Route: /project/[id]/file/[fileId].
 *  - images: pinch-zoom / pan; a tap drops a numbered pin (fractional x/y) and opens a comment composer
 *  - video (expo-video): "Comment at m:ss" pins the current time
 *  - PDF / decks / docs: opened in another app (no in-app PDF renderer), comments pin a page number
 * Every pinned comment can become a request for Omar (idempotent per message).
 * Pins are sent to the file's own thread; pins made elsewhere (e.g. in a task thread) show too when that thread is cached.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import type * as ExpoVideo from 'expo-video';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ApiError, LIMITS, radii, space, type FileItem, type Message, type Pin, type ThreadRef } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { useApi } from '@/lib/api';
import { openExternal } from '@/lib/links';
import { useOutbox } from '@/lib/outbox';
import { qk, useFiles, useMessages, type MessagePages } from '@/lib/queries';
import { useRealtime } from '@/lib/realtime';
import { routes } from '@/lib/routes';
import type { LinkedProject } from '@/lib/session';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, EmptyState, ErrorState, Field, Icon, OfflineBanner, Sheet, Skeleton, Text, Touchable, toast } from '@/ui';
import { flattenPages } from './cache';
import { mentionRoles, plainText } from './format';
import { DetailHeader, InvalidRoute, param, useLinkedParam } from './Header';
import { Formatted, usePinText } from './MessageRow';
import { useLivePoll } from './livePoll';
import { localMessage, type ChatMessage } from './model';
import { nextPinNumber, orderPinned, type Point } from './pins';
import { enqueueMessage, parsePayload, SEND_KIND } from './send';
import { ZoomImage, type PinDot } from './ZoomImage';

type VideoModule = typeof ExpoVideo;
// expo-video is native: load lazily so web / a missing module degrades to "open it instead"
let video: VideoModule | null | undefined;
const getVideo = (): VideoModule | null => {
  if (video === undefined) {
    try {
      video = require('expo-video') as VideoModule;
    } catch {
      video = null;
    }
  }
  return video;
};

type Media = 'image' | 'video' | 'doc';
const mediaOf = (f: FileItem): Media => (f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : 'doc');
type Draft = Omit<Pin, 'fileId' | 'n'>;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    root: { flex: 1 },
    stage: { flex: 3, minHeight: 220 },
    video: { flex: 1, backgroundColor: '#000' },
    doc: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.gutter },
    tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm, paddingHorizontal: space.gutter, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
    hint: { flexBasis: '100%' },
    page: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, alignSelf: 'stretch' },
    list: { flex: 2 },
    listBody: { padding: space.gutter, gap: space.md },
    item: { gap: space.xs, padding: space.md, borderRadius: radii.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    itemOn: { borderColor: c.accent },
    itemMain: { flexDirection: 'row', gap: space.md },
    num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fg },
    itemBody: { flex: 1, gap: 4 },
    row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm },
    skel: { flex: 1, padding: space.gutter, gap: space.md },
  });

/* ───────────────────────── video ───────────────────────── */

function VideoPane({ v, file, seekTo, onComment }: { v: VideoModule; file: FileItem; seekTo: number | null; onComment: (t: number) => void }) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation('chat');
  const fmt = useFmt();
  const player = v.useVideoPlayer(file.url, (p) => {
    p.timeUpdateEventInterval = 1;
  });
  const [now, setNow] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const a = player.addListener('timeUpdate', (e) => setNow(e.currentTime));
    const b = player.addListener('statusChange', ({ status }) => status === 'error' && setFailed(true));
    return () => (a.remove(), b.remove());
  }, [player]);
  useEffect(() => {
    if (seekTo === null) return;
    player.pause();
    player.currentTime = seekTo;
  }, [player, seekTo]);
  // tabs and stacks keep screens mounted: stop playback when leaving
  useFocusEffect(useCallback(() => () => player.pause(), [player]));
  if (failed) return <DocPane file={file} message={t('file.videoUnavailable')} onPage={null} />;
  return (
    <View style={{ flex: 1 }}>
      <v.VideoView player={player} nativeControls contentFit="contain" surfaceType="textureView" style={s.video} />
      <View style={s.tools}>
        <Button
          variant="accent"
          icon="message"
          onPress={() => {
            player.pause();
            onComment(Math.round(player.currentTime * 10) / 10);
          }}
        >
          {t('file.commentAt', { time: fmt.clock(now) })}
        </Button>
        <Text variant="xs" muted style={s.hint}>
          {t('file.hintVideo')}
        </Text>
      </View>
    </View>
  );
}

/* ───────────────────────── documents ───────────────────────── */

function DocPane({ file, message, onPage }: { file: FileItem; message?: string; onPage: ((page: number) => void) | null }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation(['chat', 'common']);
  const fmt = useFmt();
  const [page, setPage] = useState('');
  const [err, setErr] = useState(false);
  const submit = () => {
    const n = Number(page);
    if (!Number.isInteger(n) || n < 1 || n > 9999) return setErr(true);
    setErr(false);
    setPage('');
    onPage?.(n);
  };
  return (
    <ScrollView contentContainerStyle={s.doc} keyboardShouldPersistTaps="handled">
      <Icon name={file.type === 'application/pdf' ? 'pdf' : 'file'} size={48} color={c.muted} />
      <Text variant="h3" style={{ textAlign: 'center' }}>
        {file.name}
      </Text>
      <Text variant="small" muted>
        {fmt.bytes(file.size)}
      </Text>
      <Text variant="small" muted style={{ textAlign: 'center' }}>
        {message ?? t('chat:file.noPreview')}
      </Text>
      <Button
        icon="arrow-up-right"
        accessibilityHint={t('common:a11y.opensExternal')}
        onPress={() => void openExternal(file.url).then((ok) => ok || toast.show(t('chat:attachment.openFailed'), { tone: 'error' }))}
      >
        {t('chat:file.open')}
      </Button>
      {onPage ? (
        <View style={s.page}>
          <Field
            label={t('chat:file.pageLabel')}
            value={page}
            onChangeText={(v) => setPage(v.replace(/[^0-9]/g, '').slice(0, 4))}
            keyboardType="number-pad"
            maxLength={4}
            error={err ? t('chat:file.pageInvalid') : undefined}
            onSubmitEditing={submit}
            style={{ flex: 1 }}
          />
          <Button variant="secondary" icon="message" onPress={submit} disabled={!page}>
            {t('chat:file.pageComment')}
          </Button>
        </View>
      ) : null}
    </ScrollView>
  );
}

/* ───────────────────────── screen ───────────────────────── */

function Viewer({ project, file }: { project: LinkedProject; file: FileItem }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation(['chat', 'common']);
  const fmt = useFmt();
  const api = useApi();
  const qc = useQueryClient();
  const router = useRouter();
  const pinText = usePinText();
  const pid = project.id;
  const thread = useMemo<ThreadRef>(() => ({ kind: 'file', id: file.id }), [file.id]);
  const media = mediaOf(file);
  const v = media === 'video' ? getVideo() : null;

  useRealtime(pid);
  useLivePoll(pid, thread);
  const own = useMessages(pid, thread);
  const jobs = useOutbox(SEND_KIND);

  // every cached conversation of the project may hold pins on this file (task threads do)
  const comments = useMemo(() => {
    const seen = new Set<string>();
    const all: ChatMessage[] = [];
    for (const [, d] of qc.getQueriesData<MessagePages>({ queryKey: [...qk.project(pid), 'messages'] })) {
      for (const m of flattenPages(d)) if (m.pin?.fileId === file.id && !seen.has(m.clientMsgId)) (seen.add(m.clientMsgId), all.push(m));
    }
    for (const j of jobs) {
      const p = parsePayload(j.payload);
      if (p?.projectId === pid && p.pin?.fileId === file.id && !seen.has(j.id)) all.push(localMessage(p, j.id, j.createdAt, '', 'pending'));
    }
    return orderPinned(all, file.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `own.data` changing is the signal to re-read the caches
  }, [qc, pid, file.id, own.data, jobs]);

  const [selected, setSelected] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [seekTo, setSeekTo] = useState<number | null>(null);
  const [converted, setConverted] = useState<ReadonlySet<string>>(new Set());
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const itemY = useRef(new Map<number, number>());

  const select = useCallback((n: number) => {
    setSelected(n);
    const y = itemY.current.get(n);
    if (y !== undefined) scroller.current?.scrollTo({ y: Math.max(0, y - space.md), animated: true });
  }, []);

  const dots = useMemo<PinDot[]>(
    () =>
      comments.flatMap((m) =>
        m.pin && m.pin.x !== undefined && m.pin.y !== undefined
          ? [{ n: m.pin.n, x: m.pin.x, y: m.pin.y, label: t('chat:file.pinA11y', { n: fmt.num(m.pin.n), text: plainText(m.body) }) }]
          : [],
      ),
    [comments, t, fmt],
  );

  const send = () => {
    const body = text.trim();
    if (!draft || !body || body.length > LIMITS.message) return;
    const pin: Pin = { fileId: file.id, n: nextPinNumber(comments, file.id), ...draft };
    void enqueueMessage({ projectId: pid, body, threadParent: thread, attachments: [], mentions: mentionRoles(body), pin }).catch(() =>
      toast.show(t('common:errors.generic'), { tone: 'error' }),
    );
    setDraft(null);
    setText('');
    setSelected(pin.n);
  };

  const convert = useMutation({
    mutationFn: (m: Message) => {
      const pin = pinText(m.pin!);
      return api.createRequest(
        pid,
        {
          title: t('chat:file.requestTitle', { pin, name: file.name }).slice(0, LIMITS.title),
          description: t('chat:file.requestBody', { body: plainText(m.body), name: file.name, pin }).slice(0, LIMITS.details),
        },
        `req-${m.id}`, // one request per comment, however often it is tapped or retried
      );
    },
    onSuccess: (_task, m) => {
      setConverted((x) => new Set(x).add(m.id));
      toast.show(t('chat:file.converted'), { tone: 'success' });
      void qc.invalidateQueries({ queryKey: qk.tasks(pid) });
      void qc.invalidateQueries({ queryKey: qk.overview(pid) });
    },
    onError: (e) => toast.show(t(e instanceof ApiError && e.code === 'offline' ? 'common:errors.network' : 'common:errors.generic'), { tone: 'error' }),
  });

  const commentOnFile = () => setDraft({});
  const draftLabel = draft ? pinText({ fileId: file.id, n: nextPinNumber(comments, file.id), ...draft }) : '';

  return (
    <View style={s.root}>
      <DetailHeader
        title={file.name}
        subtitle={`${project.title} · ${fmt.bytes(file.size)}`}
        end={
          <Touchable onPress={() => router.push(routes.thread(pid, 'file', file.id))} accessibilityLabel={t('chat:thread.kind.file')}>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="message" size={22} color={c.fg} />
            </View>
          </Touchable>
        }
      />
      <OfflineBanner />
      <View style={s.stage}>
        {media === 'image' ? (
          <ZoomImage file={file} pins={dots} selected={selected} onSelect={select} onDrop={(p: Point) => setDraft({ x: p.x, y: p.y })} resetKey={resetKey} />
        ) : media === 'video' && v ? (
          <VideoPane v={v} file={file} seekTo={seekTo} onComment={(sec) => setDraft({ t: sec })} />
        ) : (
          <DocPane file={file} message={media === 'video' ? t('chat:file.videoUnavailable') : undefined} onPage={media === 'doc' ? (page) => setDraft({ page }) : null} />
        )}
      </View>
      <View style={s.tools}>
        {media === 'image' ? (
          <>
            <Text variant="xs" muted style={s.hint}>
              {t('chat:file.hintImage')}
            </Text>
            <Button variant="secondary" icon="refresh" onPress={() => setResetKey((k) => k + 1)}>
              {t('chat:file.resetZoom')}
            </Button>
          </>
        ) : null}
        <Button variant="secondary" icon="message" onPress={commentOnFile}>
          {t('chat:file.addComment')}
        </Button>
      </View>
      <ScrollView ref={scroller} style={s.list} contentContainerStyle={s.listBody} accessibilityLabel={t('chat:file.comments')}>
        <Text variant="label" accessibilityRole="header">
          {t('chat:file.comments')}
        </Text>
        {own.isPending && !comments.length ? <Skeleton height={64} radius={radii.md} /> : null}
        {own.isError && !comments.length ? <ErrorState onRetry={() => void own.refetch()} /> : null}
        {!own.isPending && !own.isError && !comments.length ? (
          <Text variant="small" muted>
            {t('chat:file.noComments')}
          </Text>
        ) : null}
        {comments.map((m) => {
          const p = m.pin!;
          const on = selected === p.n;
          const done = converted.has(m.id);
          return (
            <View key={m.clientMsgId} onLayout={(e) => itemY.current.set(p.n, e.nativeEvent.layout.y)} style={[s.item, on && s.itemOn]}>
              {/* the comment and its button are siblings, so TalkBack can reach both */}
              <Touchable
                onPress={() => {
                  setSelected(p.n);
                  if (p.t !== undefined) setSeekTo(p.t);
                }}
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${pinText(p)}, ${m.author === 'client' ? t('chat:you') : m.authorName}: ${plainText(m.body)}`}
                style={s.itemMain}
              >
                <View style={[s.num, on && { backgroundColor: c.accent }]}>
                  <Text variant="xs" color={on ? c.onAccent : c.bg} maxFontSizeMultiplier={1.2}>
                    {fmt.num(p.n)}
                  </Text>
                </View>
                <View style={s.itemBody}>
                  <Text variant="xs" muted>
                    {`${m.author === 'client' ? t('chat:you') : m.authorName} · ${pinText(p)} · ${fmt.ago(m.createdAt)}`}
                  </Text>
                  <Formatted body={m.body} mine={false} />
                  <View style={s.row}>
                    {m.local ? (
                      <>
                        <Icon name="clock" size={14} color={c.muted} />
                        <Text variant="xs" muted>
                          {t('common:state.pending')}
                        </Text>
                      </>
                    ) : null}
                    {m.resolved ? (
                      <>
                        <Icon name="check-circle" size={14} color={c.success} />
                        <Text variant="xs" muted>
                          {t('chat:resolved')}
                        </Text>
                      </>
                    ) : null}
                  </View>
                </View>
              </Touchable>
              {m.local ? null : (
                <Button
                  variant="ghost"
                  icon={done ? 'check' : 'flag'}
                  disabled={done || convert.isPending}
                  loading={convert.isPending && convert.variables?.id === m.id}
                  onPress={() => convert.mutate(m)}
                >
                  {done ? t('chat:file.converted') : t('chat:file.toRequest')}
                </Button>
              )}
            </View>
          );
        })}
      </ScrollView>

      <Sheet visible={!!draft} onClose={() => setDraft(null)} title={t('chat:file.composerTitle', { pin: draftLabel })}>
        <Field
          label={t('chat:file.composerLabel')}
          value={text}
          onChangeText={setText}
          multiline
          autoFocus
          maxLength={LIMITS.message}
          placeholder={t('chat:composer.placeholder')}
        />
        <Button variant="accent" icon="send" fullWidth disabled={!text.trim()} onPress={send}>
          {t('chat:file.send')}
        </Button>
      </Sheet>
    </View>
  );
}

export default function FileViewerScreen() {
  const { t } = useTranslation('chat');
  const p = useLocalSearchParams<{ id: string; fileId: string }>();
  const project = useLinkedParam(p.id);
  const fileId = param(p.fileId);
  if (!project || !fileId) return <InvalidRoute title={t('thread.kind.file')} />;
  return <FileRoute key={`${project.id}/${fileId}`} project={project} fileId={fileId} />;
}

function FileRoute({ project, fileId }: { project: LinkedProject; fileId: string }) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation('chat');
  const files = useFiles(project.id);
  const file = files.data?.find((f) => f.id === fileId);
  if (file) return <Viewer project={project} file={file} />;
  return (
    <View style={s.root}>
      <DetailHeader title={t('thread.kind.file')} subtitle={project.title} />
      <OfflineBanner />
      {files.isPending ? (
        <View style={s.skel} accessibilityState={{ busy: true }}>
          <Skeleton height={240} radius={radii.panel} />
          <Skeleton height={64} radius={radii.md} />
        </View>
      ) : files.isError && !files.data ? (
        <ErrorState onRetry={() => void files.refetch()} />
      ) : (
        <EmptyState icon="file" title={t('file.notFound')} style={{ flex: 1, justifyContent: 'center' }} />
      )}
    </View>
  );
}
