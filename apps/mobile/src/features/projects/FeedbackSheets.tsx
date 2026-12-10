import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LIMITS, type MilestoneKey } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useApi } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { pickFiles, uploadPicked, type PickedFile } from '@/lib/upload';
import { useTheme } from '@/theme';
import { Button, Field, Icon, Sheet, Text, Touchable, toast } from '@/ui';
import { feedbackErrorKey, useApprove, useRequestChanges } from './feedback';
import { pickErrorKey } from './files';

const styles = StyleSheet.create({
  stars: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  star: { alignItems: 'center', justifyContent: 'center', minWidth: 48, minHeight: 48 },
  files: { gap: 8 },
  file: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  ltr: { writingDirection: 'ltr' },
});

/** Our own copy for a failed submit — never the server's message. */
function useFeedbackError() {
  const { t } = useTranslation(['projects', 'common']);
  return (e: unknown) => {
    const k = feedbackErrorKey(e);
    toast.show(
      k === 'conflict' ? t('approve.conflict') : k === 'network' ? t('link.errors.offline') : k === 'rateLimited' ? t('common:errors.rateLimited') : t('common:errors.generic'),
      { tone: 'error' },
    );
  };
}

function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { c } = useTheme();
  const { t } = useTranslation('projects');
  return (
    <View style={styles.stars} accessibilityRole="radiogroup" accessibilityLabel={t('approve.rating')}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Touchable
          key={n}
          style={styles.star}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === n }}
          accessibilityLabel={t('approve.star', { count: n })}
          onPress={() => onChange(value === n ? 0 : n)}
        >
          <Icon name="star" size={28} color={n <= value ? c.highlight : c.muted} />
        </Touchable>
      ))}
    </View>
  );
}

export interface FeedbackSheetProps {
  projectId: string;
  milestone: MilestoneKey;
  /** translated milestone name */
  name: string;
  visible: boolean;
  onClose: () => void;
}

/**
 * Approve: one confirmation sheet with an optional 1–5 rating and comment, sent in the same call (the API only takes a
 * rating together with the approval). The overview flips optimistically; a failure rolls it back and says why.
 */
export function ApproveSheet({ projectId, milestone, name, next, visible, onClose }: FeedbackSheetProps & { next?: string }) {
  const { t } = useTranslation('projects');
  const approve = useApprove(projectId);
  const fail = useFeedbackError();
  const [rating, setRating] = useState(0);
  const [note, setNote] = useState('');

  const submit = () => {
    approve.mutate(
      { key: milestone, rating: rating || undefined, note: note.trim() },
      {
        onSuccess: () => {
          haptics.success();
          toast.show(t('approve.success', { milestone: name }), { tone: 'success' });
        },
        onError: fail,
      },
    );
    setRating(0);
    setNote('');
    onClose(); // optimistic: the overview already shows the step approved
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('approve.title', { milestone: name })}>
      <Text variant="body" muted>
        {next ? t('approve.body', { next }) : t('approve.bodyLast')}
      </Text>
      <Text variant="label">{t('approve.rate')}</Text>
      <Stars value={rating} onChange={setRating} />
      <Field
        label={t('approve.comment')}
        optional
        value={note}
        onChangeText={setNote}
        placeholder={t('approve.commentPlaceholder')}
        multiline
        maxLength={LIMITS.note}
      />
      <Button fullWidth icon="check" disabled={approve.isPending} onPress={submit}>
        {t('approve.confirm')}
      </Button>
    </Sheet>
  );
}

/** Request changes: a required note plus up to 3 attachments, uploaded when sent. The sheet stays open (text kept) on failure. */
export function ChangesSheet({ projectId, milestone, name, visible, onClose }: FeedbackSheetProps) {
  const { t } = useTranslation(['projects', 'common']);
  const { c } = useTheme();
  const fmt = useFmt();
  const api = useApi();
  const changes = useRequestChanges(projectId);
  const fail = useFeedbackError();
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const empty = !note.trim();

  const attach = async () => {
    try {
      const r = await pickFiles({ existing: files.length });
      if (r.rejected[0]) toast.show(t(`common:errors.${pickErrorKey(r.rejected[0].code)}`), { tone: 'error' });
      setFiles((f) => [...f, ...r.files]);
    } catch {
      toast.show(t('common:errors.generic'), { tone: 'error' });
    }
  };

  const send = async () => {
    setTouched(true);
    if (empty || busy) return;
    setBusy(true);
    try {
      const attachments = await Promise.all(files.map((f) => uploadPicked(api, f, 'project', projectId)));
      await changes.mutateAsync({ key: milestone, note: note.trim(), attachments });
      haptics.success();
      toast.show(t('changes.success'), { tone: 'success' });
      setNote('');
      setFiles([]);
      setTouched(false);
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('changes.title')}>
      <Text variant="body" muted>
        {t('changes.body', { milestone: name })}
      </Text>
      <Field
        label={t('changes.label')}
        value={note}
        onChangeText={setNote}
        placeholder={t('changes.placeholder')}
        multiline
        maxLength={LIMITS.note}
        error={touched && empty ? t('changes.noteRequired') : undefined}
        editable={!busy}
      />
      {files.length ? (
        <View style={styles.files} accessibilityRole="list">
          {files.map((f) => (
            <View key={f.uri} style={styles.file}>
              <Icon name="paperclip" size={18} color={c.muted} />
              <Text variant="small" numberOfLines={1} style={[styles.grow, styles.ltr]}>
                {`${f.name} · ${fmt.bytes(f.size)}`}
              </Text>
              <Touchable
                disabled={busy}
                accessibilityLabel={t('changes.remove', { name: f.name })}
                onPress={() => setFiles((l) => l.filter((x) => x.uri !== f.uri))}
              >
                <Icon name="close" size={20} color={c.fg} />
              </Touchable>
            </View>
          ))}
        </View>
      ) : null}
      {files.length < LIMITS.files ? (
        <Button variant="secondary" icon="paperclip" disabled={busy} onPress={() => void attach()}>
          {t('changes.attach')}
        </Button>
      ) : null}
      <Button fullWidth icon="send" loading={busy} disabled={busy} onPress={() => void send()}>
        {busy ? t('changes.sending') : t('changes.send')}
      </Button>
    </Sheet>
  );
}
