/** "New request" sheet: validated with the shared CreateRequest schema, then queued in the outbox (works offline). */
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CreateRequest, LIMITS } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { haptics } from '@/lib/haptics';
import { useOnline } from '@/lib/network';
import { newId } from '@/lib/outbox';
import { useTheme } from '@/theme';
import { Button, Field, Icon, Sheet, Text, toast } from '@/ui';
import { enqueueRequest } from './requests';

const s = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
});

export interface RequestSheetProps {
  visible: boolean;
  projectId: string;
  onClose: () => void;
  /** after the job is safely queued (the owner shows the Requests lane) */
  onCreated: () => void;
}

export function RequestSheet({ visible, projectId, onClose, onCreated }: RequestSheetProps) {
  const { t } = useTranslation('tasks');
  const { c } = useTheme();
  const online = useOnline();
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [errors, setErrors] = useState<{ title?: string; details?: string }>({});
  const [busy, setBusy] = useState(false);
  // One idempotency key per open sheet: a double-tap on Send re-enqueues the same job, which is a no-op.
  const jobId = useRef(newId());

  const send = async () => {
    const r = CreateRequest.safeParse({ title, description: details || undefined });
    if (!r.success) {
      const bad = new Set(r.error.issues.map((i) => i.path[0]));
      setErrors({ title: bad.has('title') ? t('request.errTitle') : undefined, details: bad.has('description') ? t('request.errDetails') : undefined });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await enqueueRequest({ projectId, ...r.data }, jobId.current);
    } catch {
      setBusy(false);
      toast.show(t('errors.generic'), { tone: 'error' });
      return;
    }
    haptics.success();
    toast.show(online ? t('request.saved') : t('request.savedOffline'), { tone: 'success' });
    jobId.current = newId();
    setTitle('');
    setDetails('');
    setBusy(false);
    onCreated();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('request.new')}>
      <Text variant="body" muted>
        {t('request.intro')}
      </Text>
      <Field
        label={t('request.fieldTitle')}
        placeholder={t('request.titlePlaceholder')}
        value={title}
        onChangeText={setTitle}
        maxLength={LIMITS.title}
        error={errors.title}
        returnKeyType="next"
      />
      <Field
        label={t('request.fieldDetails')}
        optional
        value={details}
        onChangeText={setDetails}
        maxLength={LIMITS.details}
        error={errors.details}
        multiline
      />
      {online ? null : (
        <View style={s.note} accessibilityLiveRegion="polite">
          <Icon name="wifi-off" size={18} color={c.muted} />
          <Text variant="small" muted style={s.grow}>
            {t('request.offline')}
          </Text>
        </View>
      )}
      <Button icon="send" fullWidth loading={busy} onPress={send}>
        {t('request.send')}
      </Button>
    </Sheet>
  );
}
