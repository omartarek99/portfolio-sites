/**
 * Message composer: multiline input, up to 3 attachments (uploaded right away, with progress), @Omar insert,
 * quick replies, send. Sending never waits for the network: the message goes to the outbox and shows as Pending.
 */
import { useQueryClient } from '@tanstack/react-query';
import { memo, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { LIMITS, radii, space, type FileRef } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { useApi } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useOnline } from '@/lib/network';
import { newId } from '@/lib/outbox';
import { qk } from '@/lib/queries';
import { emitTyping } from '@/lib/realtime';
import { pickFiles, uploadPicked, type UploadErrorCode } from '@/lib/upload';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Chip, Icon, ProgressBar, Text, Touchable, toast } from '@/ui';

interface Draft {
  id: string;
  name: string;
  progress: number;
  ref?: FileRef;
}

export interface ComposerProps {
  projectId: string;
  threadKey: string;
  onSend: (body: string, attachments: FileRef[]) => void;
  quickReplies?: boolean;
  placeholder?: string;
}

const ERR: Record<UploadErrorCode, 'common:errors.tooLarge' | 'common:errors.badType' | 'common:errors.tooMany'> = {
  size: 'common:errors.tooLarge',
  type: 'common:errors.badType',
  count: 'common:errors.tooMany',
};

const makeStyles = ({ c, f }: Theme) =>
  StyleSheet.create({
    root: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, backgroundColor: c.bg, paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.sm, gap: space.sm },
    quick: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    files: { gap: 6 },
    file: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingStart: space.md, borderRadius: radii.btn, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    fileBody: { flex: 1, gap: 4, paddingVertical: 6 },
    bar: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
    input: { flex: 1, minHeight: 48, maxHeight: 140, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radii.btn, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, color: c.fg, fontFamily: f.text, fontSize: 16, textAlignVertical: 'center' },
    icon: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.btn },
    send: { alignItems: 'center', justifyContent: 'center', width: 48, height: 48, borderRadius: radii.btn, backgroundColor: c.accent },
    off: { opacity: 0.4 },
  });

export const Composer = memo(function Composer({ projectId, threadKey, onSend, quickReplies, placeholder }: ComposerProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation(['chat', 'common']);
  const fmt = useFmt();
  const api = useApi();
  const qc = useQueryClient();
  const online = useOnline();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<Draft[]>([]);
  const sel = useRef({ start: 0, end: 0 });
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const uploading = files.some((d) => !d.ref);
  const body = text.trim() || (files.length ? '📎' : ''); // the server's convention for "attachments only"
  const canSend = !!body && !uploading && body.length <= LIMITS.message;
  const patch = (id: string, p: Partial<Draft> | null) =>
    setFiles((fs) => (p ? fs.map((d) => (d.id === id ? { ...d, ...p } : d)) : fs.filter((d) => d.id !== id)));

  const attach = async () => {
    if (files.length >= LIMITS.files) return toast.show(t('common:errors.tooMany'), { tone: 'error' });
    if (!online) return toast.show(t('common:errors.network'), { tone: 'error' });
    let picked;
    try {
      picked = await pickFiles({ existing: files.length });
    } catch {
      return toast.show(t('common:errors.generic'), { tone: 'error' });
    }
    if (picked.rejected[0]) toast.show(t(ERR[picked.rejected[0].code]), { tone: 'error' });
    const drafts = picked.files.map((f) => ({ id: newId(), name: f.name, progress: 0, file: f }));
    setFiles((fs) => [...fs, ...drafts.map(({ id, name }) => ({ id, name, progress: 0 }))]);
    for (const d of drafts) {
      try {
        const ref = await uploadPicked(api, d.file, 'project', projectId, (p) => patch(d.id, { progress: p }));
        patch(d.id, { ref, progress: 1 });
        // also list it under Files (idempotent by key), so it can be opened and previewed later
        api.addFile(projectId, ref).then(() => qc.invalidateQueries({ queryKey: qk.files(projectId) }), () => {});
      } catch {
        patch(d.id, null);
        toast.show(t('chat:composer.uploadFailed', { name: d.name }), { tone: 'error' });
      }
    }
  };

  const send = (b = body, refs = files.flatMap((d) => (d.ref ? [d.ref] : []))) => {
    if (!b || b.length > LIMITS.message) return;
    onSend(b, refs);
    haptics.tap();
    emitTyping(threadKey, false);
    setText('');
    setFiles([]);
  };

  const mention = () => {
    const token = `${t('chat:composer.mentionToken')} `;
    const { start, end } = sel.current;
    const before = text.slice(0, start);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    setText(before + pad + token + text.slice(end));
    input.current?.focus();
  };

  return (
    <View style={s.root}>
      {quickReplies && !text && !files.length ? (
        <View style={s.quick} accessibilityLabel={t('chat:quick.label')}>
          {(['great', 'changes', 'discuss'] as const).map((k) => (
            <Chip key={k} label={t(`chat:quick.${k}`)} onPress={() => send(t(`chat:quick.${k}`), [])} />
          ))}
        </View>
      ) : null}
      {files.length ? (
        <View style={s.files}>
          {files.map((d) => (
            <View key={d.id} style={s.file}>
              <Icon name="paperclip" size={16} color={c.muted} />
              <View style={s.fileBody}>
                <Text variant="small" numberOfLines={1}>
                  {d.name}
                </Text>
                {d.ref ? null : <ProgressBar value={d.progress * 100} height={4} label={t('chat:composer.uploading', { name: d.name, pct: fmt.pct(d.progress * 100) })} />}
              </View>
              <Touchable onPress={() => patch(d.id, null)} accessibilityLabel={t('chat:composer.remove', { name: d.name })} style={s.icon}>
                <Icon name="close" size={18} color={c.muted} />
              </Touchable>
            </View>
          ))}
        </View>
      ) : null}
      <View style={s.bar}>
        <Touchable onPress={() => void attach()} disabled={files.length >= LIMITS.files} accessibilityLabel={t('chat:composer.attach')} style={[s.icon, files.length >= LIMITS.files && s.off]}>
          <Icon name="paperclip" size={22} color={c.fg} />
        </Touchable>
        <Touchable onPress={mention} accessibilityLabel={t('chat:composer.mention')} style={s.icon}>
          <Text variant="label">@</Text>
        </Touchable>
        <TextInput
          ref={input}
          value={text}
          onChangeText={(v) => {
            setText(v);
            emitTyping(threadKey, v.length > 0);
          }}
          onSelectionChange={(e) => (sel.current = e.nativeEvent.selection)}
          onBlur={() => emitTyping(threadKey, false)}
          multiline
          maxLength={LIMITS.message}
          placeholder={placeholder ?? t('chat:composer.placeholder')}
          placeholderTextColor={c.faint}
          selectionColor={c.accent}
          cursorColor={c.accent}
          accessibilityLabel={t('chat:composer.label')}
          style={s.input}
        />
        <Touchable
          onPress={() => send()}
          disabled={!canSend}
          haptic={false}
          accessibilityLabel={t('common:actions.send')}
          accessibilityState={{ busy: uploading }}
          style={[s.send, !canSend && s.off]}
        >
          <Icon name="send" size={20} color={c.onAccent} />
        </Touchable>
      </View>
    </View>
  );
});
