/**
 * One list row of a conversation: a message bubble (with attachments, reactions, pin chip, delivery state), a day
 * label, or the "N new" divider. Rows are memoised on their own data; actions come from a stable context, so a
 * new message re-renders one row, not the list.
 */
import { createContext, memo, useContext, useMemo } from 'react';
import { Pressable, Text as RNText, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { radii, space, type FileItem, type FileRef, type Pin } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { openExternal } from '@/lib/links';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon, Text, Touchable, type IconName } from '@/ui';
import { parseFormat, plainText } from './format';
import { dayKey, type ChatMessage, type Row } from './model';

export interface RowActions {
  projectId: string;
  /** feedback thread → messages show their resolved state */
  feedback: boolean;
  fileFor: (ref: FileRef) => FileItem | undefined;
  onActions: (m: ChatMessage) => void;
  onReact: (m: ChatMessage, emoji: string) => void;
  onPicker: (m: ChatMessage) => void;
  onOpenFile: (ref: FileRef) => void;
  onOpenPin: (fileId: string) => void;
  onRetry: (id: string) => void;
  onDismiss: (id: string) => void;
}
export const RowCtx = createContext<RowActions | null>(null);
const useRow = () => useContext(RowCtx)!;

const THUMB = { w: 200, h: 150 };

const makeStyles = ({ c, f }: Theme) =>
  StyleSheet.create({
    row: { paddingHorizontal: space.gutter, paddingTop: 2, paddingBottom: 2, gap: 4 },
    head: { paddingTop: space.md },
    mine: { alignItems: 'flex-end' },
    theirs: { alignItems: 'flex-start' },
    meta: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' },
    bubble: { maxWidth: '84%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18 },
    bubbleMine: { backgroundColor: c.accent, borderBottomEndRadius: 6 },
    bubbleTheirs: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderBottomStartRadius: 6 },
    failed: { opacity: 0.7 },
    bold: { fontFamily: f.semibold },
    italic: { fontStyle: 'italic' },
    code: { fontFamily: f.mono, fontSize: 14 },
    codeMine: { backgroundColor: 'rgba(255,255,255,0.18)' },
    codeTheirs: { backgroundColor: c.surfaceRaised },
    link: { textDecorationLine: 'underline' },
    mention: { fontFamily: f.semibold },
    edited: { marginTop: 2 },
    thumb: { width: THUMB.w, height: THUMB.h, borderRadius: radii.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised, overflow: 'hidden' },
    file: { flexDirection: 'row', alignItems: 'center', gap: space.sm, maxWidth: 280, paddingHorizontal: space.md, borderRadius: radii.btn, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    fileText: { flexShrink: 1 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    react: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, minHeight: 36, borderRadius: radii.pill, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    reactOn: { borderColor: c.accent, backgroundColor: c.surfaceRaised },
    hit: { minHeight: 48, justifyContent: 'center' },
    status: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
    sep: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.gutter, paddingVertical: space.md },
    line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.border },
    newLine: { flex: 1, height: 1, backgroundColor: c.highlight },
  });

/** `*bold*`, `_italic_`, `code`, https links (allow-listed opener) and @mentions, as nested text. */
export const Formatted = memo(function Formatted({ body, mine }: { body: string; mine: boolean }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('common');
  const spans = useMemo(() => parseFormat(body), [body]);
  const ink = mine ? c.onAccent : c.fg;
  return (
    <Text variant="body" color={ink}>
      {spans.map((sp, i) => {
        switch (sp.t) {
          case 'text':
            return sp.v;
          case 'bold':
            return <RNText key={i} style={s.bold}>{sp.v}</RNText>;
          case 'italic':
            return <RNText key={i} style={s.italic}>{sp.v}</RNText>;
          case 'code':
            return <RNText key={i} style={[s.code, mine ? s.codeMine : s.codeTheirs]}>{sp.v}</RNText>;
          case 'link':
            return (
              <RNText key={i} style={s.link} accessibilityRole="link" accessibilityHint={t('a11y.opensExternal')} onPress={() => void openExternal(sp.href)}>
                {sp.v}
              </RNText>
            );
          case 'mention':
            return <RNText key={i} style={[s.mention, { color: mine ? c.onAccent : c.accent }]}>{sp.v}</RNText>;
        }
      })}
    </Text>
  );
});

const isImage = (type: string) => type.startsWith('image/');
const fileIcon = (type: string): IconName => (isImage(type) ? 'image' : type.startsWith('video/') ? 'video' : type === 'application/pdf' ? 'pdf' : 'file');

function Attachment({ refItem }: { refItem: FileRef }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const fmt = useFmt();
  const { t } = useTranslation('chat');
  const a = useRow();
  const file = a.fileFor(refItem);
  const label = t('attachment.a11y', { name: refItem.name, size: fmt.bytes(refItem.size) });
  if (file?.thumbUrl && isImage(file.type)) {
    return (
      <Touchable onPress={() => a.onOpenFile(refItem)} accessibilityLabel={label} accessibilityHint={t('attachment.openHint')}>
        <View style={s.thumb}>
          {/* thumbnails only — the full image loads in the viewer */}
          <Image source={{ uri: file.thumbUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} recyclingKey={file.id} accessibilityIgnoresInvertColors />
        </View>
      </Touchable>
    );
  }
  return (
    <Touchable onPress={() => a.onOpenFile(refItem)} accessibilityLabel={label} style={s.file}>
      <Icon name={fileIcon(refItem.type)} size={20} color={c.muted} />
      <View style={s.fileText}>
        <Text variant="small" numberOfLines={1}>
          {refItem.name}
        </Text>
        <Text variant="xs" muted>
          {fmt.bytes(refItem.size)}
        </Text>
      </View>
    </Touchable>
  );
}

function Reactions({ m }: { m: ChatMessage }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const fmt = useFmt();
  const { t } = useTranslation('chat');
  const a = useRow();
  if (!m.reactions.length) return null;
  return (
    <View style={s.chips}>
      {m.reactions.map((r) => {
        const on = r.by.includes('client');
        return (
          <Touchable
            key={r.emoji}
            onPress={() => a.onReact(m, r.emoji)}
            accessibilityLabel={t('reactions.a11y', { emoji: r.emoji, count: r.by.length, n: fmt.num(r.by.length) })}
            accessibilityHint={t(on ? 'reactions.removeHint' : 'reactions.addHint')}
            accessibilityState={{ selected: on }}
            style={s.hit}
          >
            <View style={[s.react, on && s.reactOn]}>
              <RNText>{r.emoji}</RNText>
              <Text variant="xs" color={on ? c.accent : c.muted}>
                {fmt.num(r.by.length)}
              </Text>
            </View>
          </Touchable>
        );
      })}
      <Touchable onPress={() => a.onPicker(m)} accessibilityLabel={t('reactions.add')} style={s.hit}>
        <View style={s.react}>
          <Icon name="smile" size={16} color={c.muted} />
        </View>
      </Touchable>
    </View>
  );
}

function Status({ m, receipt }: { m: ChatMessage; receipt: boolean }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation(['chat', 'common']);
  const a = useRow();
  if (m.local === 'pending') {
    return (
      <View style={s.status} accessibilityLiveRegion="polite">
        <Icon name="clock" size={14} color={c.muted} />
        <Text variant="xs" muted>
          {t('common:state.pending')}
        </Text>
      </View>
    );
  }
  if (m.local === 'failed') {
    return (
      <View style={s.status} accessibilityLiveRegion="polite">
        <Icon name="alert" size={14} color={c.danger} />
        <Text variant="xs" color={c.danger}>
          {t('chat:status.failed')}
        </Text>
        <Touchable onPress={() => a.onRetry(m.id)} accessibilityLabel={t('chat:status.retryA11y')} style={s.hit}>
          <Text variant="label" color={c.accent}>
            {t('common:actions.retry')}
          </Text>
        </Touchable>
        <Touchable onPress={() => a.onDismiss(m.id)} accessibilityLabel={t('chat:status.discard')} style={[s.hit, { alignItems: 'center' }]}>
          <Icon name="trash" size={16} color={c.muted} />
        </Touchable>
      </View>
    );
  }
  if (!receipt) return null;
  return (
    <View style={s.status}>
      <Icon name={m.seenByOther ? 'eye' : 'check'} size={14} color={m.seenByOther ? c.accent : c.muted} />
      <Text variant="xs" muted>
        {t(m.seenByOther ? 'common:state.seen' : 'common:state.sent')}
      </Text>
    </View>
  );
}

const Bubble = memo(function Bubble({ m, head, receipt }: { m: ChatMessage; head: boolean; receipt: boolean }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const fmt = useFmt();
  const { t } = useTranslation(['chat', 'common']);
  const a = useRow();
  const mine = m.author === 'client';
  const name = mine ? t('chat:you') : m.authorName;
  const time = fmt.time(m.createdAt);
  const text = useMemo(() => plainText(m.body), [m.body]);
  const pinOf = usePinText();
  const pinLabel = m.pin ? pinOf(m.pin) : '';
  return (
    <View style={[s.row, head && s.head, mine ? s.mine : s.theirs]}>
      {head ? (
        <View style={s.meta}>
          <Text variant="label">{name}</Text>
          <Text variant="xs" muted>
            {time}
          </Text>
        </View>
      ) : null}
      {m.pin ? (
        <Touchable onPress={() => a.onOpenPin(m.pin!.fileId)} accessibilityLabel={t('chat:pin.open', { label: pinLabel })} style={s.hit}>
          <View style={[s.react, { gap: 6 }]}>
            <Icon name="pin" size={14} color={c.accent} />
            <Text variant="xs">{pinLabel}</Text>
          </View>
        </Touchable>
      ) : null}
      <Pressable
        onLongPress={() => a.onActions(m)}
        delayLongPress={300}
        disabled={!!m.local}
        accessibilityRole="text"
        accessibilityLabel={t('chat:a11y.message', { name, text, time })}
        accessibilityHint={m.local ? undefined : t('chat:a11y.actionsHint')}
        style={[s.bubble, mine ? s.bubbleMine : s.bubbleTheirs, m.local === 'failed' && s.failed]}
      >
        <Formatted body={m.body} mine={mine} />
        {m.editedAt ? (
          <Text variant="xs" color={mine ? c.onAccent : c.muted} style={s.edited}>
            {t('common:state.edited')}
          </Text>
        ) : null}
      </Pressable>
      {m.attachments.map((r) => (
        <Attachment key={r.key} refItem={r} />
      ))}
      {a.feedback && m.resolved ? (
        <View style={s.status}>
          <Icon name="check-circle" size={14} color={c.success} />
          <Text variant="xs" muted>
            {t('chat:resolved')}
          </Text>
        </View>
      ) : null}
      <Reactions m={m} />
      {mine ? <Status m={m} receipt={receipt} /> : null}
    </View>
  );
});

/** "Pin 3", "Pin 3 · 1:05", "Pin 3 · page 4" */
export function usePinText() {
  const { t } = useTranslation('chat');
  const fmt = useFmt();
  return (p: Pin) =>
    p.t !== undefined
      ? t('pin.atTime', { n: fmt.num(p.n), time: fmt.clock(p.t) })
      : p.page !== undefined
        ? t('pin.atPage', { n: fmt.num(p.n), page: fmt.num(p.page) })
        : t('pin.label', { n: fmt.num(p.n) });
}

function DaySep({ at }: { at: string }) {
  const s = useStyles(makeStyles);
  const fmt = useFmt();
  const { t } = useTranslation('chat');
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000).toISOString());
  const k = dayKey(at);
  const label = k === today ? t('day.today') : k === yesterday ? t('day.yesterday') : fmt.dateLong(at);
  return (
    <View style={s.sep} accessibilityRole="header">
      <View style={s.line} />
      <Text variant="xs" muted>
        {label}
      </Text>
      <View style={s.line} />
    </View>
  );
}

function NewDivider({ count }: { count: number }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('chat');
  const fmt = useFmt();
  return (
    <View style={s.sep}>
      <View style={s.newLine} />
      <Text variant="label" color={c.highlight}>
        {t('newCount', { count, n: fmt.num(count) })}
      </Text>
      <View style={s.newLine} />
    </View>
  );
}

export const MessageRow = memo(function MessageRow({ row }: { row: Row }) {
  if (row.kind === 'day') return <DaySep at={row.at} />;
  if (row.kind === 'new') return <NewDivider count={row.count} />;
  return <Bubble m={row.m} head={row.head} receipt={row.receipt} />;
});
