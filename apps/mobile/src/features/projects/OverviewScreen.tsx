import { memo, useMemo, useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { milestoneLabelKey, space, type FileItem, type Milestone, type ProjectOverview } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useOnline } from '@/lib/network';
import { useFiles, useOverview } from '@/lib/queries';
import { routes } from '@/lib/routes';
import { useActiveProject, type LinkedProject } from '@/lib/session';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, ErrorState, Icon, ProgressRing, Screen, Skeleton, Text, Touchable } from '@/ui';
import { WaitingOnMeCard } from '@/features/tasks/WaitingOnMeCard';
import { ApproveSheet, ChangesSheet } from './FeedbackSheets';
import { FileThumb } from './FileThumb';
import { NotifyCard } from './NotifyCard';
import { useOpenFile } from './files';

const THUMBS = 4;
const THUMB = 64;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: space.lg },
    skel: { flex: 1, gap: space.lg, padding: space.gutter },
    card: { gap: space.md },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    grow: { flex: 1, gap: 2 },
    thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    more: { width: THUMB, height: THUMB, borderRadius: 12, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' },
    actions: { gap: space.sm },
    list: { gap: 6 },
    item: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    key: { writingDirection: 'ltr' },
    notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderColor: c.warning },
    // stepper
    step: { flexDirection: 'row', gap: 12 },
    rail: { alignItems: 'center', width: 28 },
    dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.borderStrong, backgroundColor: c.bg },
    dotDone: { borderColor: c.accent, backgroundColor: c.accent },
    dotCurrent: { borderColor: c.accent },
    inner: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent },
    line: { flex: 1, width: 2, minHeight: 16, backgroundColor: c.border },
    lineDone: { backgroundColor: c.accent },
    stepBody: { flex: 1, gap: 2, paddingBottom: space.md },
  });

/* ─────────────── timeline ─────────────── */

const Step = memo(function Step({ m, n, total, name, last }: { m: Milestone; n: number; total: number; name: string; last: boolean }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation(['projects', 'common']);
  const fmt = useFmt();
  const state = t(`common:step.${m.status}`);
  const detail =
    m.status === 'done' && m.approvedAt
      ? [t('overview.approvedOn', { date: fmt.date(m.approvedAt) }), m.rating ? t('overview.rated', { n: fmt.num(m.rating) }) : null].filter(Boolean).join(' · ')
      : m.dueDate && m.status !== 'done'
        ? t('overview.due', { date: fmt.date(m.dueDate) })
        : null;
  return (
    <View style={s.step} accessible accessibilityLabel={[t('common:a11y.stepOf', { n, total, name, state }), detail].filter(Boolean).join('. ')}>
      <View style={s.rail}>
        <View style={[s.dot, m.status === 'done' && s.dotDone, m.status === 'current' && s.dotCurrent]}>
          {m.status === 'done' ? <Icon name="check" size={16} color={c.onAccent} /> : m.status === 'current' ? <View style={s.inner} /> : null}
        </View>
        {last ? null : <View style={[s.line, m.status === 'done' && s.lineDone]} />}
      </View>
      <View style={s.stepBody}>
        <Text variant="label" muted={m.status === 'upcoming'}>
          {name}
        </Text>
        <Text variant="xs" muted>
          {detail ? `${state} · ${detail}` : state}
        </Text>
      </View>
    </View>
  );
});

function Timeline({ o, label }: { o: ProjectOverview; label: (m: Milestone) => string }) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation('projects');
  const ms = o.project.milestones;
  return (
    <Card style={s.card}>
      <Text variant="h3" accessibilityRole="header">
        {t('overview.timeline')}
      </Text>
      <View accessibilityRole="list">
        {ms.map((m, i) => (
          <Step key={m.key} m={m} n={i + 1} total={ms.length} name={label(m)} last={i === ms.length - 1} />
        ))}
      </View>
    </Card>
  );
}

/* ─────────────── done so far ─────────────── */

function DoneSoFar({ o }: { o: ProjectOverview }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation(['projects', 'common']);
  const fmt = useFmt();
  return (
    <Card style={s.card}>
      <View style={s.row}>
        <ProgressRing value={o.project.percentDone} size={64} label={t('common:a11y.percentComplete', { pct: Math.round(o.project.percentDone) })} />
        <View style={s.grow}>
          <Text variant="h3" accessibilityRole="header">
            {t('overview.done.title')}
          </Text>
          <Text variant="small" muted>
            {t('overview.done.count', { done: fmt.num(o.doneCount), total: fmt.num(o.totalCount) })}
          </Text>
        </View>
      </View>
      <View style={s.list}>
        <Text variant="label">{t('overview.done.last')}</Text>
        {o.lastDone.length ? (
          o.lastDone.map((d) => (
            <View key={d.key} style={s.item}>
              <Icon name="check-circle" size={18} color={c.success} />
              <Text variant="small" style={s.grow}>
                <Text variant="small" muted style={s.key}>{`${d.key} `}</Text>
                {d.title}
              </Text>
            </View>
          ))
        ) : (
          <Text variant="small" muted>
            {t('overview.done.nothing')}
          </Text>
        )}
      </View>
      <View style={s.list}>
        <Text variant="label">{t('overview.done.next')}</Text>
        {o.next.length ? (
          o.next.map((d) => (
            <View key={d.key} style={s.item}>
              <Icon name="clock" size={18} color={c.muted} />
              <Text variant="small" style={s.grow}>
                <Text variant="small" muted style={s.key}>{`${d.key} `}</Text>
                {d.title}
              </Text>
            </View>
          ))
        ) : (
          <Text variant="small" muted>
            {t('overview.done.nextNone')}
          </Text>
        )}
      </View>
    </Card>
  );
}

/* ─────────────── current step ─────────────── */

function CurrentStep({ project, o, label }: { project: LinkedProject; o: ProjectOverview; label: (m: Milestone) => string }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('projects');
  const fmt = useFmt();
  const router = useRouter();
  const online = useOnline();
  const files = useFiles(project.id).data;
  const open = useOpenFile(project.id);
  const [sheet, setSheet] = useState<'approve' | 'changes' | null>(null);

  const ms = o.project.milestones;
  const i = ms.findIndex((m) => m.status === 'current');
  const m = ms[i];
  const deliverables = useMemo(
    () => (m ? (files ?? []).filter((f: FileItem) => f.kind === 'deliverable' && f.milestoneKey === m.key) : []),
    [files, m],
  );

  if (!m) {
    return (
      <Card glow style={s.card}>
        <View style={s.row}>
          <Icon name="check-circle" size={28} color={c.success} />
          <Text variant="h3" style={s.grow} accessibilityRole="header">
            {t('overview.delivered.title')}
          </Text>
        </View>
        <Text variant="body" muted>
          {t('overview.delivered.body')}
        </Text>
      </Card>
    );
  }

  const name = label(m);
  const next = ms[i + 1];
  const paused = o.project.status === 'paused';
  return (
    <Card style={s.card}>
      <View>
        <Text variant="xs" muted>
          {`${t('overview.current.title')} · ${t('overview.current.stepOf', { n: fmt.num(i + 1), total: fmt.num(ms.length) })}`}
        </Text>
        <Text variant="h2" accessibilityRole="header">
          {name}
        </Text>
        {m.dueDate ? (
          <Text variant="small" muted>
            {t('overview.due', { date: fmt.date(m.dueDate) })}
          </Text>
        ) : null}
      </View>
      {deliverables.length ? (
        <>
          <Text variant="label">{t('overview.current.deliverables')}</Text>
          <View style={s.thumbs}>
            {deliverables.slice(0, THUMBS).map((f) => (
              <Touchable key={f.id} onPress={() => open(f)} accessibilityLabel={t('overview.current.open', { name: f.name })}>
                <FileThumb file={f} size={THUMB} />
              </Touchable>
            ))}
            {deliverables.length > THUMBS ? (
              <Touchable style={s.more} onPress={() => router.push(routes.files())} accessibilityLabel={t('overview.current.viewAll')}>
                <Text variant="small">{t('overview.current.more', { count: deliverables.length - THUMBS })}</Text>
              </Touchable>
            ) : null}
          </View>
          <Button variant="ghost" icon="file" onPress={() => router.push(routes.files())}>
            {t('overview.current.viewAll')}
          </Button>
        </>
      ) : (
        <Text variant="small" muted>
          {t('overview.current.none')}
        </Text>
      )}
      {paused ? null : (
        <View style={s.actions}>
          <Button fullWidth icon="check" disabled={!online} onPress={() => setSheet('approve')}>
            {t('overview.approve')}
          </Button>
          <Button fullWidth variant="secondary" icon="edit" disabled={!online} onPress={() => setSheet('changes')}>
            {t('overview.changes')}
          </Button>
        </View>
      )}
      <ApproveSheet
        projectId={project.id}
        milestone={m.key}
        name={name}
        next={next ? label(next) : undefined}
        visible={sheet === 'approve'}
        onClose={() => setSheet(null)}
      />
      <ChangesSheet projectId={project.id} milestone={m.key} name={name} visible={sheet === 'changes'} onClose={() => setSheet(null)} />
    </Card>
  );
}

/* ─────────────── screen ─────────────── */

function Overview({ project }: { project: LinkedProject }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation(['projects', 'common']);
  const fmt = useFmt();
  const online = useOnline();
  const q = useOverview(project.id);
  const o = q.data;
  const label = (m: Milestone) => t(`milestone.${milestoneLabelKey(project.kind, m.key)}`);

  if (q.isPending) {
    return (
      <View style={s.skel} accessibilityLabel={t('common:state.loading')}>
        <Skeleton height={220} radius={24} />
        <Skeleton height={160} radius={24} />
        <Skeleton height={280} radius={24} />
      </View>
    );
  }
  if (!o) return <ErrorState title={t('overview.loadFailed')} onRetry={() => void q.refetch()} />;

  const stale = (!online || q.isError) && q.dataUpdatedAt > 0;
  return (
    <Screen refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={c.accent} colors={[c.accent]} />}>
      <View style={s.page}>
        {stale ? (
          <Text variant="xs" muted accessibilityLiveRegion="polite">
            {t('common:state.updated', { when: fmt.ago(new Date(q.dataUpdatedAt).toISOString()) })}
          </Text>
        ) : null}
        {o.project.status === 'paused' ? (
          <Card style={s.notice}>
            <Icon name="clock" size={22} color={c.warning} />
            <Text variant="small" style={s.grow}>
              {t('overview.paused')}
            </Text>
          </Card>
        ) : null}
        <CurrentStep project={project} o={o} label={label} />
        <WaitingOnMeCard projectId={project.id} />
        <NotifyCard />
        <DoneSoFar o={o} />
        <Timeline o={o} label={label} />
      </View>
    </Screen>
  );
}

/** Projects → Overview: current step (approve / request changes), what's waiting on the client, progress and the milestone timeline. */
export default function OverviewScreen() {
  const project = useActiveProject();
  return project ? <Overview key={project.id} project={project} /> : null;
}
