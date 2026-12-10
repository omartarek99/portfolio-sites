import { memo, useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ACTIVITY_TYPES, space, type Activity, type ActivityType, type FileItem, type ProjectKind } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { qk, useActivity } from '@/lib/queries';
import { routes } from '@/lib/routes';
import { useActiveProject } from '@/lib/session';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Card, Chip, EmptyState, ErrorState, Icon, Skeleton, Text, Touchable, type IconName } from '@/ui';
import { activitySentence, activityTarget } from './activity';
import { useOpenFile } from './files';

const FILTERS = ['all', ...ACTIVITY_TYPES] as const;
type Filter = (typeof FILTERS)[number];

const ICON: Record<ActivityType, IconName> = {
  task_moved: 'board',
  task_completed: 'check-circle',
  file_uploaded: 'upload',
  milestone_approved: 'star',
  milestone_changes: 'edit',
  comment_added: 'message',
  request_created: 'plus',
  request_triaged: 'flag',
  digest: 'bell',
};

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    root: { flex: 1 },
    chips: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.gutter, paddingVertical: space.md },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12 },
    well: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border },
    body: { flex: 1, gap: 2 },
    digest: { marginVertical: space.sm, gap: 8 },
    digestHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    grow: { flex: 1 },
    stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
    stat: { minWidth: 72, gap: 2 },
    skel: { gap: space.lg, paddingHorizontal: space.gutter, paddingTop: space.md },
    footer: { paddingVertical: space.lg, alignItems: 'center' },
  });

type RowProps = { item: Activity; kind: ProjectKind; onOpen?: (a: Activity) => void };

const Row = memo(function Row({ item, kind, onOpen }: RowProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('projects');
  const fmt = useFmt();
  const sentence = activitySentence(t, item, kind);
  const when = fmt.ago(item.createdAt);
  const actor = t(`activity.actor.${item.actor}`);
  const press = onOpen ? () => onOpen(item) : undefined;

  if (item.type === 'digest') {
    const n = (k: 'done' | 'next' | 'needed') => fmt.num(Number(item.meta[k]) || 0);
    const summary = t('activity.digest.summary', { done: n('done'), next: n('next'), needed: n('needed') });
    return (
      <Card
        style={s.digest}
        onPress={press}
        accessibilityLabel={`${t('activity.digest.title')}. ${summary}. ${when}`}
        accessibilityHint={press ? t('activity.openHint') : undefined}
      >
        <View style={s.digestHead}>
          <Icon name="bell" size={20} color={c.accent} />
          <Text variant="label" style={s.grow}>
            {t('activity.digest.title')}
          </Text>
          <Text variant="xs" muted>
            {when}
          </Text>
        </View>
        <View style={s.stats}>
          {(['done', 'next', 'needed'] as const).map((k) => (
            <View key={k} style={s.stat}>
              <Text variant="h3">{n(k)}</Text>
              <Text variant="xs" muted>
                {t(`activity.digest.${k}`)}
              </Text>
            </View>
          ))}
        </View>
      </Card>
    );
  }

  const content = (
    <>
      <View style={s.well}>
        <Icon name={ICON[item.type]} size={18} color={c.fg} />
      </View>
      <View style={s.body}>
        <Text variant="body">{sentence}</Text>
        <Text variant="xs" muted>
          {`${actor} · ${when}`}
        </Text>
      </View>
      {press ? <Icon name="chevron-end" size={18} color={c.muted} /> : null}
    </>
  );
  const label = `${sentence}. ${actor}, ${when}`;
  return press ? (
    <Touchable onPress={press} style={s.row} accessibilityLabel={label} accessibilityHint={t('activity.openHint')}>
      {content}
    </Touchable>
  ) : (
    <View style={s.row} accessible accessibilityLabel={label}>
      {content}
    </View>
  );
});

const keyOf = (a: Activity) => a.id;
const typeOf = (a: Activity) => (a.type === 'digest' ? 'digest' : 'row');

function Feed({ projectId, kind }: { projectId: string; kind: ProjectKind }) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation(['projects', 'common']);
  const router = useRouter();
  const qc = useQueryClient();
  const openFile = useOpenFile(projectId);
  const [filter, setFilter] = useState<Filter>('all');
  const q = useActivity(projectId, filter === 'all' ? undefined : filter);
  const items = useMemo(() => q.data?.pages.flat() ?? [], [q.data]);

  const onOpen = useCallback(
    (a: Activity) => {
      const target = activityTarget(projectId, a);
      if (!target) return;
      if (typeof target === 'object' && 'file' in target) {
        const f = qc.getQueryData<FileItem[]>(qk.files(projectId))?.find((x) => x.id === target.file);
        if (f) openFile(f);
        else router.push(routes.file(projectId, target.file));
      } else router.push(target);
    },
    [projectId, qc, openFile, router],
  );

  const render = useCallback(
    ({ item }: ListRenderItemInfo<Activity>) => <Row item={item} kind={kind} onOpen={activityTarget(projectId, item) ? onOpen : undefined} />,
    [kind, onOpen, projectId],
  );
  const more = useCallback(() => {
    if (q.hasNextPage && !q.isFetchingNextPage && !q.isError) void q.fetchNextPage();
  }, [q]);

  let body;
  if (q.isPending) {
    body = (
      <View style={s.skel} accessibilityLabel={t('common:state.loading')}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} height={44} />
        ))}
      </View>
    );
  } else if (q.isError && !items.length) {
    body = <ErrorState title={t('activity.loadFailed')} onRetry={() => void q.refetch()} />;
  } else {
    body = (
      <FlashList
        data={items}
        renderItem={render}
        keyExtractor={keyOf}
        getItemType={typeOf}
        accessibilityRole="list"
        contentContainerStyle={{ paddingHorizontal: space.gutter, paddingBottom: space.xxl }}
        onEndReached={more}
        onEndReachedThreshold={0.5}
        refreshing={q.isRefetching && !q.isFetchingNextPage}
        onRefresh={() => void q.refetch()}
        ListEmptyComponent={
          <EmptyState icon="clock" title={t('activity.empty.title')} body={filter === 'all' ? t('activity.empty.body') : t('activity.empty.filtered')} />
        }
        ListFooterComponent={
          q.isFetchingNextPage ? (
            <View style={s.footer}>
              <Text variant="small" muted accessibilityLiveRegion="polite">
                {t('activity.loadingMore')}
              </Text>
            </View>
          ) : null
        }
      />
    );
  }

  return (
    <View style={s.root}>
      <View accessibilityRole="toolbar" accessibilityLabel={t('activity.filterLabel')}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {FILTERS.map((f) => (
            <Chip key={f} label={t(`activity.filters.${f}`)} selected={filter === f} onPress={() => setFilter(f)} />
          ))}
        </ScrollView>
      </View>
      {body}
    </View>
  );
}

/** Projects → Activity: newest-first feed of everything that happened, filterable by type. */
export default function ActivityScreen() {
  const project = useActiveProject();
  return project ? <Feed key={project.id} projectId={project.id} kind={project.kind} /> : null;
}
