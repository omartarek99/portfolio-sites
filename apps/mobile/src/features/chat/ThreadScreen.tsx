/**
 * A feedback thread on a task / milestone / file, or a reply thread under a #general message.
 * Route: /project/[id]/thread/[kind]/[threadId] — every param is validated (kind ∈ THREAD_KINDS, project linked here).
 */
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { MILESTONE_KEYS, milestoneLabelKey, space, ThreadRef, type MilestoneKey } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { qk, useFiles, useMessages, useTasks, type MessagePages } from '@/lib/queries';
import { routes } from '@/lib/routes';
import type { LinkedProject } from '@/lib/session';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon, Text, Touchable } from '@/ui';
import { flattenPages } from './cache';
import { Conversation } from './Conversation';
import { DetailHeader, InvalidRoute, param, useLinkedParam } from './Header';
import { Formatted } from './MessageRow';
import { feedbackStats } from './model';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    top: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm, paddingStart: space.gutter, paddingEnd: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border, backgroundColor: c.surface },
    summary: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: space.sm, minWidth: 160 },
    link: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space.sm },
    parent: { gap: 4, paddingHorizontal: space.gutter, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border, backgroundColor: c.surface },
  });

function Thread({ project, thread }: { project: LinkedProject; thread: ThreadRef }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation(['chat', 'projects']);
  const fmt = useFmt();
  const router = useRouter();
  const qc = useQueryClient();
  const pid = project.id;
  const feedback = thread.kind !== 'message';
  const task = useTasks(pid).data?.find((x) => x.id === thread.id);
  const file = useFiles(pid).data?.find((x) => x.id === thread.id);
  const q = useMessages(pid, thread);
  const stats = useMemo(() => feedbackStats(flattenPages(q.data as MessagePages | undefined)), [q.data]);
  // a reply thread hangs off a #general message we usually have cached already
  const parent = useMemo(
    () => (thread.kind === 'message' ? flattenPages(qc.getQueryData<MessagePages>(qk.messages(pid, null))).find((m) => m.id === thread.id) : undefined),
    [qc, pid, thread],
  );

  const title =
    thread.kind === 'task' && task
      ? t('chat:thread.title.task', { key: task.key, title: task.title })
      : thread.kind === 'milestone'
        ? t('chat:thread.title.milestone', { name: t(`projects:milestone.${milestoneLabelKey(project.kind, thread.id as MilestoneKey)}`) })
        : thread.kind === 'file' && file
          ? t('chat:thread.title.file', { name: file.name })
          : thread.kind === 'message'
            ? t('chat:thread.title.message')
            : t(`chat:thread.kind.${thread.kind}`);

  const open =
    thread.kind === 'task'
      ? { label: t('chat:thread.openTask'), go: () => router.push(routes.task(pid, thread.id)) }
      : thread.kind === 'file'
        ? { label: t('chat:thread.openFile'), go: () => router.push(routes.file(pid, thread.id)) }
        : null;

  const top = feedback ? (
    <View style={s.top}>
      <View style={s.summary} accessibilityLiveRegion="polite">
        <Icon name="check-circle" size={16} color={stats.total && stats.resolved === stats.total ? c.success : c.muted} />
        <Text variant="small" muted>
          {t('chat:thread.summary', { count: stats.total, n: fmt.num(stats.total), resolved: fmt.num(stats.resolved) })}
        </Text>
      </View>
      {open ? (
        <Touchable onPress={open.go} accessibilityLabel={open.label} style={s.link}>
          <Text variant="label" color={c.accent}>
            {open.label}
          </Text>
          <Icon name="chevron-end" size={16} color={c.accent} />
        </Touchable>
      ) : null}
    </View>
  ) : parent ? (
    <View style={s.parent}>
      <Text variant="xs" muted>
        {t('chat:thread.replyingTo', { name: parent.author === 'client' ? t('chat:you') : parent.authorName })}
      </Text>
      <Formatted body={parent.body} mine={false} />
    </View>
  ) : null;

  return (
    <View style={{ flex: 1 }}>
      <DetailHeader title={title} subtitle={`${project.title} · ${t(`chat:thread.kind.${thread.kind}`)}`} />
      <Conversation
        projectId={pid}
        thread={thread}
        feedback={feedback}
        top={top}
        emptyTitle={t('chat:thread.emptyTitle')}
        emptyBody={t('chat:thread.emptyBody')}
      />
    </View>
  );
}

export default function ThreadScreen() {
  const { t } = useTranslation('chat');
  const p = useLocalSearchParams<{ id: string; kind: string; threadId: string }>();
  const project = useLinkedParam(p.id);
  const ref = ThreadRef.safeParse({ kind: param(p.kind), id: param(p.threadId) });
  const ok = ref.success && (ref.data.kind !== 'milestone' || (MILESTONE_KEYS as readonly string[]).includes(ref.data.id));
  if (!project || !ok) return <InvalidRoute title={t('thread.title.message')} />;
  return <Thread key={`${project.id}/${ref.data.kind}/${ref.data.id}`} project={project} thread={ref.data} />;
}
