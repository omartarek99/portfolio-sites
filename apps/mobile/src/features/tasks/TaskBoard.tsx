/** Phone board: ONE column at a time, a segmented control with counts, swipe left/right between columns, plus the client's Requests lane. */
import { useCallback, useContext, useMemo, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { TASK_STATUSES, space, type Task, type TaskStatus } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useStyles, type Theme } from '@/theme';
import { Chip, EmptyState, ScreenInsetContext, SegmentedControl } from '@/ui';
import { RequestCard, TaskCard } from './TaskCard';
import { SwipePager } from './SwipePager';
import { columnCounts, columnTasks, type RequestItem } from './taskLogic';

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    tabs: { paddingHorizontal: space.gutter, paddingBottom: space.sm, gap: space.sm },
    chip: { alignSelf: 'flex-start' },
    item: { marginBottom: space.md },
  });

export interface TaskBoardProps {
  tasks: Task[];
  requests: RequestItem[];
  /** scrolls away with the list (Waiting on me) */
  header: ReactElement;
  /** 0-3 = status columns, 4 = Requests */
  page: number;
  onPage: (i: number) => void;
  onOpen: (task: Task) => void;
  onOpenRequest: (taskId: string) => void;
  onRetry: (id: string) => void;
  onDismiss: (id: string) => void;
  refreshing: boolean;
  onRefresh: () => void;
}

const taskKey = (t: Task) => t.id;
const requestKey = (r: RequestItem) => r.id;

export function TaskBoard(p: TaskBoardProps) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation('tasks');
  const fmt = useFmt();
  const fab = useContext(ScreenInsetContext);
  const pages = p.requests.length ? TASK_STATUSES.length + 1 : TASK_STATUSES.length;
  const page = Math.min(p.page, pages - 1);
  const status: TaskStatus | undefined = TASK_STATUSES[page];

  const counts = useMemo(() => columnCounts(p.tasks), [p.tasks]);
  const options = useMemo(
    () => TASK_STATUSES.map((st) => ({ value: st, label: t('board.segment', { label: t(`status.${st}`), count: fmt.num(counts[st]) }) })),
    [counts, t, fmt],
  );
  const column = useMemo(() => (status ? columnTasks(p.tasks, status) : []), [p.tasks, status]);

  const { onOpen, onOpenRequest, onRetry, onDismiss } = p;
  const renderTask = useCallback(
    ({ item }: ListRenderItemInfo<Task>) => (
      <View style={s.item}>
        <TaskCard task={item} onOpen={onOpen} />
      </View>
    ),
    [onOpen, s],
  );
  const renderRequest = useCallback(
    ({ item }: ListRenderItemInfo<RequestItem>) => (
      <View style={s.item}>
        <RequestCard item={item} onOpen={onOpenRequest} onRetry={onRetry} onDismiss={onDismiss} />
      </View>
    ),
    [onOpenRequest, onRetry, onDismiss, s],
  );
  const content = useMemo(() => ({ paddingHorizontal: space.gutter, paddingBottom: space.xxl + fab }), [fab]);

  return (
    <>
      <View style={s.tabs}>
        <SegmentedControl<TaskStatus | 'requests'>
          options={options}
          value={status ?? 'requests'}
          onChange={(v) => p.onPage(TASK_STATUSES.indexOf(v as TaskStatus))}
          accessibilityLabel={t('board.group')}
        />
        {p.requests.length ? (
          <Chip
            icon="message"
            label={t('board.requests', { count: fmt.num(p.requests.length) })}
            selected={!status}
            onPress={() => p.onPage(TASK_STATUSES.length)}
            style={s.chip}
          />
        ) : null}
      </View>
      <SwipePager index={page} count={pages} onIndex={p.onPage}>
        {status ? (
          <FlashList
            key={status}
            data={column}
            renderItem={renderTask}
            keyExtractor={taskKey}
            ListHeaderComponent={p.header}
            ListEmptyComponent={<EmptyState icon="list" title={t(`empty.status.${status}.title`)} body={t(`empty.status.${status}.body`)} />}
            contentContainerStyle={content}
            refreshing={p.refreshing}
            onRefresh={p.onRefresh}
          />
        ) : (
          <FlashList
            key="requests"
            data={p.requests}
            renderItem={renderRequest}
            keyExtractor={requestKey}
            ListHeaderComponent={p.header}
            contentContainerStyle={content}
            refreshing={p.refreshing}
            onRefresh={p.onRefresh}
          />
        )}
      </SwipePager>
    </>
  );
}
