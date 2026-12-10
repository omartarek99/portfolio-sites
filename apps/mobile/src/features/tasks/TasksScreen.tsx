/** Projects → Tasks tab (Jira-style, simplified for clients): Waiting-on-me card, Board | List, Requests lane, "New request". */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { space, type ProjectKind, type Task } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { outbox, useOutbox, useOutboxFailed } from '@/lib/outbox';
import { useOverview, useTasks } from '@/lib/queries';
import { routes } from '@/lib/routes';
import { useActiveProject } from '@/lib/session';
import { useStyles, type Theme } from '@/theme';
import { Button, EmptyState, ErrorState, OfflineBanner, SegmentedControl, Skeleton, toast } from '@/ui';
import { RequestSheet } from './RequestSheet';
import { TaskBoard } from './TaskBoard';
import { TaskList } from './TaskList';
import { WaitingOnMeCard } from './WaitingOnMeCard';
import { retryRequest } from './requests';
import { REQUEST_KIND, buildRequests, type FilterKey, type SortKey } from './taskLogic';
import { useTasksView, type TasksView } from './useTasksView';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    root: { flex: 1 },
    bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md, paddingHorizontal: space.gutter, paddingVertical: space.md },
    toggle: { flexGrow: 1, flexShrink: 1, minWidth: 168, maxWidth: 280 },
    waiting: { marginBottom: space.md },
    skeleton: { gap: space.md, paddingHorizontal: space.gutter, paddingTop: space.sm },
  });

/** `?filter=waiting` (from the Waiting-on-me card's "See all") opens the list pre-filtered. */
const useFilterParam = () => useLocalSearchParams<{ filter?: string }>().filter;

export default function TasksScreen() {
  const project = useActiveProject();
  const { t } = useTranslation(['tasks', 'common']);
  const s = useStyles(makeStyles);
  if (!project) {
    return (
      <View style={s.root}>
        <EmptyState icon="list" title={t('noProject.title')} body={t('noProject.body')} />
      </View>
    );
  }
  return <Tasks projectId={project.id} kind={project.kind} />;
}

function Tasks({ projectId, kind }: { projectId: string; kind: ProjectKind }) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation(['tasks', 'common']);
  const router = useRouter();
  const tasksQ = useTasks(projectId);
  const overviewQ = useOverview(projectId);
  const jobs = useOutbox(REQUEST_KIND);
  const failed = useOutboxFailed(REQUEST_KIND);
  const stored = useTasksView((st) => st.view);
  const setStored = useTasksView((st) => st.setView);

  const filterParam = useFilterParam();
  const [override, setOverride] = useState<TasksView | null>(null);
  const [active, setActive] = useState<FilterKey[]>(() => (filterParam === 'waiting' ? ['waiting'] : []));
  const [sort, setSort] = useState<SortKey>('priority');
  const [page, setPage] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    if (filterParam === 'waiting') {
      setActive(['waiting']);
      setOverride('list');
    }
  }, [filterParam]);
  const view = override ?? stored;

  const tasks = tasksQ.data;
  const requests = useMemo(() => buildRequests(tasks ?? [], jobs, failed, projectId), [tasks, jobs, failed, projectId]);

  const openTask = useCallback((task: Task) => router.push(routes.task(projectId, task.id)), [router, projectId]);
  const openRequest = useCallback((taskId: string) => router.push(routes.task(projectId, taskId)), [router, projectId]);
  const dismiss = useCallback((id: string) => outbox.dismissFailed(id), []);
  const retry = useCallback(
    async (id: string) => {
      const job = failed.find((f) => f.id === id);
      if (!job || !(await retryRequest(id, job.payload))) toast.show(t('errors.generic'), { tone: 'error' });
    },
    [failed, t],
  );
  const { refetch } = tasksQ;
  const { refetch: refetchOverview } = overviewQ;
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled([refetch(), refetchOverview()]);
    setRefreshing(false);
  }, [refetch, refetchOverview]);

  const toggleFilter = useCallback((f: FilterKey) => setActive((a) => (a.includes(f) ? a.filter((x) => x !== f) : [...a, f])), []);
  const clearFilters = useCallback(() => setActive([]), []);
  const toggleSort = useCallback(() => setSort((x) => (x === 'priority' ? 'due' : 'priority')), []);
  const changeView = useCallback(
    (v: TasksView) => {
      setOverride(null);
      setStored(v);
    },
    [setStored],
  );
  const viewOptions = useMemo(
    () => [
      { value: 'board' as const, label: t('view.board'), icon: 'board' as const },
      { value: 'list' as const, label: t('view.list'), icon: 'list' as const },
    ],
    [t],
  );
  const header = useMemo(
    () => (view === 'list' && active.includes('waiting') ? null : <WaitingOnMeCard projectId={projectId} style={s.waiting} />),
    [view, active, projectId, s],
  );

  let body;
  if (tasksQ.isPending) {
    body =
      tasksQ.fetchStatus === 'paused' ? (
        <ErrorState title={t('errors.offline')} onRetry={() => void refetch()} />
      ) : (
        <View style={s.skeleton} accessible accessibilityLabel={t('common:state.loading')} accessibilityState={{ busy: true }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={132} radius={24} />
          ))}
        </View>
      );
  } else if (!tasks) {
    body = <ErrorState title={t('error.title')} onRetry={() => void refetch()} />;
  } else if (!tasks.length && !requests.length) {
    body = <EmptyState icon="list" title={t('empty.all.title')} body={t('empty.all.body')} action={{ label: t('request.new'), onPress: () => setSheet(true) }} />;
  } else if (view === 'board') {
    body = (
      <TaskBoard
        tasks={tasks}
        requests={requests}
        header={header ?? <View />}
        page={page}
        onPage={setPage}
        onOpen={openTask}
        onOpenRequest={openRequest}
        onRetry={retry}
        onDismiss={dismiss}
        refreshing={refreshing}
        onRefresh={refresh}
      />
    );
  } else {
    body = (
      <TaskList
        tasks={tasks}
        requests={requests}
        milestones={overviewQ.data?.project.milestones ?? []}
        kind={kind}
        header={header}
        active={active}
        onToggleFilter={toggleFilter}
        onClearFilters={clearFilters}
        sort={sort}
        onToggleSort={toggleSort}
        onOpen={openTask}
        onOpenRequest={openRequest}
        onRetry={retry}
        onDismiss={dismiss}
        refreshing={refreshing}
        onRefresh={refresh}
      />
    );
  }

  return (
    <View style={s.root}>
      <OfflineBanner />
      {tasks?.length || requests.length ? (
        <View style={s.bar}>
          <SegmentedControl options={viewOptions} value={view} onChange={changeView} accessibilityLabel={t('view.label')} style={s.toggle} />
          <Button variant="secondary" icon="plus" onPress={() => setSheet(true)}>
            {t('request.new')}
          </Button>
        </View>
      ) : null}
      {body}
      <RequestSheet
        visible={sheet}
        projectId={projectId}
        onClose={() => setSheet(false)}
        onCreated={() => {
          setSheet(false);
          setPage(4); // land on the Requests lane so the Pending card is visible
        }}
      />
    </View>
  );
}
