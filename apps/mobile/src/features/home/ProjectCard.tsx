import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { Project } from '@vizo/shared';
import { WaitingOnMeCard } from '@/features/tasks/WaitingOnMeCard';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { useOverview } from '@/lib/queries';
import { routes } from '@/lib/routes';
import type { LinkedProject } from '@/lib/session';
import { Badge, Button, Card, ProgressRing, Skeleton, StatusChip, Text, type Tone } from '@/ui';

const s = StyleSheet.create({
  card: { gap: 16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  grow: { flex: 1, gap: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
});

const TONE: Record<Project['status'], Tone> = { active: 'info', paused: 'warning', delivered: 'success' };

/** Compact card for the linked (active) project: title, progress, status, unread, what's waiting on the client. */
export function ProjectCard({ project }: { project: LinkedProject }) {
  const { t } = useTranslation('home');
  const fmt = useFmt();
  const router = useRouter();
  const { data, isPending, fetchStatus } = useOverview(project.id);
  const loading = isPending && fetchStatus !== 'paused'; // paused = offline with nothing cached: show the notice, not a spinner forever
  const p = data?.project;
  const unread = (p?.unread.chat ?? 0) + (p?.unread.tasks ?? 0);

  return (
    <Card large style={s.card}>
      <View style={s.head}>
        {p ? (
          <ProgressRing value={p.percentDone} size={72} />
        ) : loading ? (
          <Skeleton width={72} height={72} radius={36} />
        ) : null}
        <View style={s.grow}>
          <Text variant="h3" numberOfLines={2}>
            {project.title}
          </Text>
          {p ? (
            <View style={s.meta}>
              <StatusChip tone={TONE[p.status]} label={t(`project.status.${p.status}`)} />
              <Badge count={unread} />
            </View>
          ) : loading ? (
            <Skeleton width={120} height={24} radius={12} />
          ) : null}
          {data && data.totalCount > 0 ? (
            <Text variant="small" muted>
              {t('project.tasksDone', { done: fmt.num(data.doneCount), total: fmt.num(data.totalCount) })}
            </Text>
          ) : null}
        </View>
      </View>
      {!data && !loading ? (
        <Text variant="small" muted>
          {t('project.unavailable')}
        </Text>
      ) : null}
      <WaitingOnMeCard projectId={project.id} />
      <Button variant="secondary" fullWidth icon="board" onPress={() => router.navigate(routes.project())}>
        {t('project.open')}
      </Button>
    </Card>
  );
}
