/** Small presentational pieces shared by the card, the Waiting-on-me rows and the detail sheet. Status is always icon + text. */
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Priority, Task, TaskLabel, TaskStatus } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon, ProgressBar, StatusChip, Text, type IconName, type Tone } from '@/ui';
import { checklistProgress, dueState } from './taskLogic';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
    wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
    tag: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 6, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    bar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    grow: { flex: 1 },
  });

/* ───────── priority: glyph + word (Jira-style chevrons), never colour alone ───────── */

const PRIORITY_PATH: Record<Priority, string> = {
  low: 'm6 9 6 6 6-6',
  medium: 'M5 9h14M5 15h14',
  high: 'm6 15 6-6 6 6',
  urgent: 'm6 11 6-6 6 6M6 19l6-6 6 6',
};

export function PriorityLabel({ priority }: { priority: Priority }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('tasks');
  const tint = { low: c.muted, medium: c.fg, high: c.warning, urgent: c.danger }[priority];
  return (
    <View style={s.row}>
      <Svg width={14} height={14} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Path d={PRIORITY_PATH[priority]} fill="none" stroke={tint} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      <Text variant="xs" color={priority === 'low' || priority === 'medium' ? undefined : tint} muted={priority === 'low'}>
        {t(`priority.${priority}`)}
      </Text>
    </View>
  );
}

/* ───────── due date: overdue is flagged with an icon and the word "Overdue" ───────── */

export function useDue(task: Pick<Task, 'dueDate' | 'status'>) {
  const { t } = useTranslation('tasks');
  const fmt = useFmt();
  const st = dueState(task);
  if (!task.dueDate || !st) return null;
  const date = fmt.date(task.dueDate);
  return {
    overdue: st === 'overdue',
    text: st === 'overdue' ? t('due.overdue', { date }) : st === 'today' ? t('due.today') : st === 'tomorrow' ? t('due.tomorrow') : t('due.on', { date }),
    a11y: st === 'overdue' ? t('due.overdueA11y', { date }) : st === 'today' ? t('due.today') : st === 'tomorrow' ? t('due.tomorrow') : t('due.on', { date }),
  };
}

export function DueLabel({ task }: { task: Pick<Task, 'dueDate' | 'status'> }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const due = useDue(task);
  if (!due) return null;
  return (
    <View style={s.row}>
      <Icon name={due.overdue ? 'alert' : 'clock'} size={14} color={due.overdue ? c.danger : c.muted} />
      <Text variant="xs" color={due.overdue ? c.danger : undefined} muted={!due.overdue}>
        {due.text}
      </Text>
    </View>
  );
}

/* ───────── status / labels / blocked / checklist ───────── */

const STATUS_LOOK: Record<TaskStatus, { tone: Tone; icon: IconName }> = {
  todo: { tone: 'neutral', icon: 'list' },
  in_progress: { tone: 'info', icon: 'refresh' },
  client_review: { tone: 'warning', icon: 'eye' },
  done: { tone: 'success', icon: 'check-circle' },
};

export function StatusPill({ status }: { status: TaskStatus }) {
  const { t } = useTranslation('tasks');
  return <StatusChip label={t(`status.${status}`)} {...STATUS_LOOK[status]} />;
}

export function LabelTags({ labels, max = 3 }: { labels: readonly TaskLabel[]; max?: number }) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation('tasks');
  if (!labels.length) return null;
  return (
    <View style={s.wrap}>
      {labels.slice(0, max).map((l) => (
        <View key={l} style={s.tag}>
          <Text variant="xs" muted>
            {t(`label.${l}`)}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A flag, not a column — always carries its reason. */
export function BlockedFlag({ reason }: { reason: string }) {
  const { t } = useTranslation('tasks');
  return <StatusChip tone="danger" icon="lock" label={t('blocked.flag', { reason })} />;
}

export function ChecklistBar({ task }: { task: Pick<Task, 'checklist'> }) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation('tasks');
  const fmt = useFmt();
  const p = checklistProgress(task);
  if (!p.total) return null;
  const done = fmt.num(p.done);
  const total = fmt.num(p.total);
  return (
    <View style={s.bar}>
      <ProgressBar value={p.pct} height={6} label={t('checklist.progressA11y', { done, total })} style={s.grow} />
      <Text variant="xs" muted>
        {t('checklist.progress', { done, total })}
      </Text>
    </View>
  );
}
