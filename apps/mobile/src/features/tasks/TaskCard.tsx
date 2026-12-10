/** Board / list card for a task, and the card for a client request (Requests lane). Memoised: rows only re-render when their data changes. */
import { memo, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Task } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, Icon, StatusChip, Text, type Tone } from '@/ui';
import { BlockedFlag, ChecklistBar, DueLabel, LabelTags, PriorityLabel, StatusPill, useDue } from './TaskParts';
import { checklistProgress, ltr, type RequestItem } from './taskLogic';

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    card: { gap: 10, padding: 16 },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
    meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 6 },
    who: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  });

export interface TaskCardProps {
  task: Task;
  onOpen: (task: Task) => void;
  /** list view mixes statuses, the board column already implies it */
  showStatus?: boolean;
}

export const TaskCard = memo(function TaskCard({ task, onOpen, showStatus }: TaskCardProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('tasks');
  const fmt = useFmt();
  const due = useDue(task);
  const prog = checklistProgress(task);
  const open = useCallback(() => onOpen(task), [onOpen, task]);
  const mine = task.assignee === 'client';
  const label = [
    t('a11y.card', { key: ltr(task.key), title: task.title }),
    t(`status.${task.status}`),
    t('priority.a11y', { label: t(`priority.${task.priority}`) }),
    due?.a11y,
    t('assignee.a11y', { who: t(`assignee.${task.assignee}`) }),
    prog.total ? t('checklist.progress', { done: fmt.num(prog.done), total: fmt.num(prog.total) }) : undefined,
    task.blockedReason ? t('blocked.flag', { reason: task.blockedReason }) : undefined,
  ]
    .filter(Boolean)
    .join(t('sep'));

  return (
    <Card padded={false} onPress={open} accessibilityLabel={label} accessibilityHint={t('a11y.openTask')} style={s.card}>
      <View style={s.top}>
        <Text variant="xs" muted style={{ writingDirection: 'ltr' }}>
          {task.key}
        </Text>
        <PriorityLabel priority={task.priority} />
      </View>
      <Text variant="label" numberOfLines={3}>
        {task.title}
      </Text>
      {showStatus ? <StatusPill status={task.status} /> : null}
      <LabelTags labels={task.labels} />
      <ChecklistBar task={task} />
      <View style={s.meta}>
        <DueLabel task={task} />
        <View style={s.who}>
          <Icon name="user" size={14} color={mine ? c.accent : c.muted} />
          <Text variant="xs" muted={!mine}>
            {t(`assignee.${task.assignee}`)}
          </Text>
        </View>
      </View>
      {task.blockedReason ? <BlockedFlag reason={task.blockedReason} /> : null}
    </Card>
  );
});

/* ───────── requests lane ───────── */

export const REQUEST_LOOK: Record<RequestItem['state'], { tone: Tone; icon: 'clock' | 'check-circle' | 'close' | 'alert' }> = {
  sending: { tone: 'neutral', icon: 'clock' },
  pending: { tone: 'neutral', icon: 'clock' },
  accepted: { tone: 'success', icon: 'check-circle' },
  declined: { tone: 'danger', icon: 'close' },
  failed: { tone: 'danger', icon: 'alert' },
};

export interface RequestCardProps {
  item: RequestItem;
  /** only requests that exist on the server can be opened */
  onOpen?: (taskId: string) => void;
  onRetry?: (id: string) => void;
  onDismiss?: (id: string) => void;
}

export const RequestCard = memo(function RequestCard({ item, onOpen, onRetry, onDismiss }: RequestCardProps) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation('tasks');
  const state = t(`request.state.${item.state}`);
  const help = item.state === 'declined' ? (item.reason ? t('request.reason', { reason: item.reason }) : undefined) : t(`request.help.${item.state}`);
  const open = item.taskId && onOpen ? () => onOpen(item.taskId!) : undefined;
  const label = [item.key ? ltr(item.key) : undefined, item.title, state, help].filter(Boolean).join(t('sep'));
  return (
    <Card padded={false} onPress={open} accessibilityLabel={label} accessibilityHint={open ? t('a11y.openTask') : undefined} style={s.card}>
      <View style={s.top}>
        {item.key ? (
          <Text variant="xs" muted style={{ writingDirection: 'ltr' }}>
            {item.key}
          </Text>
        ) : (
          <View />
        )}
        <StatusChip label={state} {...REQUEST_LOOK[item.state]} />
      </View>
      <Text variant="label" numberOfLines={3}>
        {item.title}
      </Text>
      {help ? (
        <Text variant="small" muted>
          {help}
        </Text>
      ) : null}
      {item.state === 'failed' ? (
        <View style={s.actions}>
          <Button variant="secondary" icon="refresh" onPress={() => onRetry?.(item.id)}>
            {t('request.retry')}
          </Button>
          <Button variant="ghost" onPress={() => onDismiss?.(item.id)}>
            {t('request.dismiss')}
          </Button>
        </View>
      ) : null}
    </Card>
  );
});
