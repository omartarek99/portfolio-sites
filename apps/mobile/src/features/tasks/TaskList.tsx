/** List view: grouped by milestone (current first), filter chips (Mine / Waiting on me / Due this week / Blocked) and a priority|due sort. */
import { useCallback, useContext, useMemo, type ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { milestoneLabelKey, space, type Milestone, type ProjectKind, type Task } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useStyles, type Theme } from '@/theme';
import { Chip, EmptyState, ScreenInsetContext, Text } from '@/ui';
import { RequestCard, TaskCard } from './TaskCard';
import { FILTERS, filterTasks, groupByMilestone, sortTasks, type FilterKey, type RequestItem, type SortKey } from './taskLogic';

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    chips: { paddingHorizontal: space.gutter, gap: space.sm, alignItems: 'center' },
    item: { marginBottom: space.md },
    head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, paddingTop: space.sm, paddingBottom: space.md },
  });

type Row =
  | { type: 'header'; id: string; label: string; count: number }
  | { type: 'task'; id: string; task: Task }
  | { type: 'request'; id: string; item: RequestItem };

const rowKey = (r: Row) => r.id;
const rowType = (r: Row) => r.type;

export interface TaskListProps {
  tasks: Task[];
  requests: RequestItem[];
  milestones: readonly Milestone[];
  kind: ProjectKind;
  header: ReactElement | null;
  active: FilterKey[];
  onToggleFilter: (f: FilterKey) => void;
  onClearFilters: () => void;
  sort: SortKey;
  onToggleSort: () => void;
  onOpen: (task: Task) => void;
  onOpenRequest: (taskId: string) => void;
  onRetry: (id: string) => void;
  onDismiss: (id: string) => void;
  refreshing: boolean;
  onRefresh: () => void;
}

export function TaskList(p: TaskListProps) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation('tasks');
  const fmt = useFmt();
  const fab = useContext(ScreenInsetContext);

  const rows = useMemo(() => {
    const groups = groupByMilestone(sortTasks(filterTasks(p.tasks.filter((x) => !x.isRequest), p.active), p.sort), p.milestones);
    const out: Row[] = groups.flatMap((g) => [
      { type: 'header' as const, id: `h:${g.key}`, label: g.key === 'none' ? t('milestone.none') : t(`milestone.${milestoneLabelKey(p.kind, g.key)}`), count: g.tasks.length },
      ...g.tasks.map((task) => ({ type: 'task' as const, id: task.id, task })),
    ]);
    // requests aren't tasks to filter; they only show while the list is unfiltered
    if (!p.active.length && p.requests.length) {
      out.push({ type: 'header', id: 'h:requests', label: t('lane.requests'), count: p.requests.length });
      out.push(...p.requests.map((item) => ({ type: 'request' as const, id: `r:${item.id}`, item })));
    }
    return out;
  }, [p.tasks, p.requests, p.active, p.sort, p.milestones, p.kind, t]);

  const { onOpen, onOpenRequest, onRetry, onDismiss } = p;
  const renderRow = useCallback(
    ({ item }: ListRenderItemInfo<Row>) =>
      item.type === 'header' ? (
        <View style={s.head}>
          <Text variant="h3" accessibilityRole="header">
            {item.label}
          </Text>
          <Text variant="small" muted>
            {t('taskCount', { count: item.count, n: fmt.num(item.count) })}
          </Text>
        </View>
      ) : (
        <View style={s.item}>
          {item.type === 'task' ? <TaskCard task={item.task} onOpen={onOpen} showStatus /> : <RequestCard item={item.item} onOpen={onOpenRequest} onRetry={onRetry} onDismiss={onDismiss} />}
        </View>
      ),
    [s, t, fmt, onOpen, onOpenRequest, onRetry, onDismiss],
  );
  const content = useMemo(() => ({ paddingHorizontal: space.gutter, paddingBottom: space.xxl + fab }), [fab]);

  return (
    <>
      <View accessibilityRole="toolbar" accessibilityLabel={t('filter.group')}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {FILTERS.map((f) => (
            <Chip key={f} label={t(`filter.${f}`)} selected={p.active.includes(f)} onPress={() => p.onToggleFilter(f)} />
          ))}
          <Chip icon="filter" label={t('sort.label', { by: t(`sort.${p.sort}`) })} onPress={p.onToggleSort} />
        </ScrollView>
      </View>
      <FlashList
        data={rows}
        renderItem={renderRow}
        keyExtractor={rowKey}
        getItemType={rowType}
        ListHeaderComponent={p.header}
        ListEmptyComponent={
          <EmptyState
            icon="filter"
            title={t('empty.filtered.title')}
            body={t('empty.filtered.body')}
            action={p.active.length ? { label: t('empty.filtered.clear'), onPress: p.onClearFilters } : undefined}
          />
        }
        contentContainerStyle={content}
        refreshing={p.refreshing}
        onRefresh={p.onRefresh}
      />
    </>
  );
}
