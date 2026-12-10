import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from '@/i18n';
import { ensurePushPermission, pushStatus } from '@/lib/push';
import { kv } from '@/lib/storage';
import { useTheme } from '@/theme';
import { Button, Card, Icon, Text, toast } from '@/ui';

const DISMISSED = 'vizo.notify.dismissed';

const styles = StyleSheet.create({
  card: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

/** Asks for notification permission in context (never on launch). Only shown while the system answer is still open. */
export function NotifyCard() {
  const { t } = useTranslation('projects');
  const { c } = useTheme();
  const [show, setShow] = useState(false);

  useEffect(() => {
    let live = true;
    void Promise.all([pushStatus(), kv.getItem(DISMISSED).catch(() => '1')]).then(([s, gone]) => live && setShow(s === 'undetermined' && !gone));
    return () => {
      live = false;
    };
  }, []);

  if (!show) return null;
  const later = () => {
    setShow(false);
    void kv.setItem(DISMISSED, '1').catch(() => {});
  };
  const enable = async () => {
    const r = await ensurePushPermission();
    setShow(false);
    if (r === 'denied') toast.show(t('notify.denied'));
  };

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Icon name="bell" size={24} color={c.accent} />
        <Text variant="h3" style={styles.grow} accessibilityRole="header">
          {t('notify.title')}
        </Text>
      </View>
      <Text variant="small" muted>
        {t('notify.body')}
      </Text>
      <View style={styles.actions}>
        <Button icon="bell" onPress={() => void enable()}>
          {t('notify.enable')}
        </Button>
        <Button variant="ghost" onPress={later}>
          {t('notify.later')}
        </Button>
      </View>
    </Card>
  );
}
