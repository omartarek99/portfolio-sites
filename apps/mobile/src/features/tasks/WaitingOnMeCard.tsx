/** "Waiting on you" — the tasks the client must act on, most urgent first. Hidden when there is nothing to do. Used by Home, Overview and the Tasks screen. */
import { memo, useCallback, useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import type { Task } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useOverview } from '@/lib/queries';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Card, Divider, Icon, Text, Touchable } from '@/ui';
import './requests'; // registers the 'request.create' outbox handler at launch (Home renders this card)
import { DueLabel, useDue } from './TaskParts';
import { ltr, selectWaiting } from './taskLogic';

const MAX_ROWS = 3;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    card: { padding: 0, gap: 0 },
    head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
    headText: { flex: 1 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
    well: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border },
    body: { flex: 1, gap: 2 },
    more: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  });

const Row = memo(function Row({ task, onOpen }: { task: Task; onOpen: (task: Task) => void }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('tasks');
  const due = useDue(task);
  const review = task.status === 'client_review';
  const hint = review ? t('waiting.review') : t('waiting.provide');
  const label = [t('a11y.card', { key: ltr(task.key), title: task.title }), hint, due?.a11y].filter(Boolean).join(t('sep'));
  return (
    <Touchable onPress={() => onOpen(task)} accessibilityLabel={label} accessibilityHint={t('a11y.openTask')} style={s.row}>
      <View style={s.well}>
        <Icon name={review ? 'eye' : 'upload'} size={18} color={c.fg} />
      </View>
      <View style={s.body}>
        <Text variant="xs" muted style={{ writingDirection: 'ltr', alignSelf: 'flex-start' }}>
          {task.key}
        </Text>
        <Text variant="label" numberOfLines={2}>
          {task.title}
        </Text>
        <Text variant="small" muted>
          {hint}
        </Text>
        <DueLabel task={task} />
      </View>
      <Icon name="chevron-end" size={18} color={c.muted} />
    </Touchable>
  );
});

export function WaitingOnMeCard({ projectId, style }: { projectId: string; style?: StyleProp<ViewStyle> }) {
  const s = useStyles(makeStyles);
  const router = useRouter();
  const { t } = useTranslation('tasks');
  const fmt = useFmt();
  const overview = useOverview(projectId).data;
  const waiting = useMemo(() => selectWaiting(overview?.waitingOnMe ?? []), [overview]);
  const open = useCallback((task: Task) => router.push(routes.task(projectId, task.id)), [router, projectId]);
  if (!waiting.length) return null;
  const n = fmt.num(waiting.length);
  return (
    <Card padded={false} style={[s.card, style]}>
      <View style={s.head}>
        <View style={s.headText}>
          <Text variant="h3" accessibilityRole="header">
            {t('waiting.title')}
          </Text>
          <Text variant="small" muted>
            {t('waiting.count', { count: waiting.length, n })}
          </Text>
        </View>
      </View>
      {waiting.slice(0, MAX_ROWS).map((task, i) => (
        <View key={task.id}>
          {i > 0 ? <Divider /> : null}
          <Row task={task} onOpen={open} />
        </View>
      ))}
      {waiting.length > MAX_ROWS ? (
        <Touchable onPress={() => router.push(routes.tasks('waiting'))} accessibilityLabel={t('waiting.all')} style={s.more}>
          <Text variant="label">{t('waiting.all')}</Text>
          <Icon name="chevron-end" size={16} />
        </Touchable>
      ) : null}
    </Card>
  );
}

export default WaitingOnMeCard;
