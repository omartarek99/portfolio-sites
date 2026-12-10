/** The two review steps for a task in Client review: confirm Approve, or write what should change (note required). */
import { useState } from 'react';
import { LIMITS } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { Button, Field, Sheet, Text } from '@/ui';
import { ltr } from './taskLogic';

export function ApproveSheet({ visible, taskKey, busy, onConfirm, onClose }: { visible: boolean; taskKey: string; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  const { t } = useTranslation('tasks');
  return (
    <Sheet visible={visible} onClose={onClose} title={t('action.approveTitle', { key: ltr(taskKey) })}>
      <Text variant="body" muted>
        {t('action.approveBody')}
      </Text>
      <Button icon="check" fullWidth loading={busy} onPress={onConfirm}>
        {t('action.approveConfirm')}
      </Button>
    </Sheet>
  );
}

export function ChangesSheet({ visible, busy, onSend, onClose }: { visible: boolean; busy: boolean; onSend: (note: string) => void; onClose: () => void }) {
  const { t } = useTranslation('tasks');
  const [note, setNote] = useState('');
  const [error, setError] = useState(false);
  const send = () => {
    const trimmed = note.trim();
    if (!trimmed) return setError(true);
    setError(false);
    onSend(trimmed);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t('action.changesTitle')}>
      <Field
        label={t('action.changesLabel')}
        hint={t('action.changesHint')}
        value={note}
        onChangeText={(v) => {
          setNote(v);
          if (error) setError(false);
        }}
        maxLength={LIMITS.note}
        multiline
        error={error ? t('action.changesRequired') : undefined}
      />
      <Button icon="send" fullWidth loading={busy} onPress={send}>
        {t('action.changesSend')}
      </Button>
    </Sheet>
  );
}
