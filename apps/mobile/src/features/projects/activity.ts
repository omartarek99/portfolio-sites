import type { TFunction } from 'i18next';
import type { Href } from 'expo-router';
import { MILESTONE_KEYS, TASK_STATUSES, THREAD_KINDS, milestoneLabelKey, type Activity, type MilestoneKey, type ProjectKind } from '@vizo/shared';
import { routes } from '@/lib/routes';

type T = TFunction<'projects'>;
const one = <V extends string>(list: readonly V[]) => (v?: string): v is V => !!v && (list as readonly string[]).includes(v);
const isMilestone = one(MILESTONE_KEYS);
const isStatus = one(TASK_STATUSES);
const isThread = one(THREAD_KINDS);
/** Keeps "VZ-12" / file names readable inside Arabic sentences (Unicode LTR isolate). */
const iso = (s: string) => `⁦${s}⁩`;

/**
 * One feed sentence from the language-neutral `type` + `meta` the server stores. Every server string is checked
 * against our enums before it is used as a key; unknown or missing facts fall back to the `_plain` wording.
 */
export function activitySentence(t: T, a: Pick<Activity, 'type' | 'meta'>, kind: ProjectKind): string {
  const m = a.meta;
  const taskKey = iso(m.taskKey ?? '—');
  const milestone = isMilestone(m.milestone) ? t(`milestone.${milestoneLabelKey(kind, m.milestone)}`) : t('activity.thread.milestone');
  switch (a.type) {
    case 'task_moved':
      return m.taskKey && isStatus(m.from) && isStatus(m.to)
        ? t('activity.sentence.task_moved', { taskKey, from: t(`activity.status.${m.from}`), to: t(`activity.status.${m.to}`) })
        : t('activity.sentence.task_moved_plain', { taskKey });
    case 'task_completed':
      return m.title ? t('activity.sentence.task_completed', { taskKey, title: m.title }) : t('activity.sentence.task_completed_plain', { taskKey });
    case 'file_uploaded':
      return m.fileName ? t('activity.sentence.file_uploaded', { fileName: iso(m.fileName) }) : t('activity.sentence.file_uploaded_plain');
    case 'milestone_approved':
      return /^[1-5]$/.test(m.rating ?? '')
        ? t('activity.sentence.milestone_approved_rated', { milestone, rating: m.rating })
        : t('activity.sentence.milestone_approved', { milestone });
    case 'milestone_changes':
      return t('activity.sentence.milestone_changes', { milestone });
    case 'comment_added':
      if (m.taskKey) return t('activity.sentence.comment_added', { taskKey });
      return isThread(m.threadKind) ? t('activity.sentence.comment_added_on', { what: t(`activity.thread.${m.threadKind}`) }) : t('activity.sentence.comment_added_plain');
    case 'request_created':
      if (m.kind === 'deletion') return t('activity.sentence.request_deletion');
      return m.taskKey && m.title ? t('activity.sentence.request_created', { taskKey, title: m.title }) : t('activity.sentence.request_created_plain');
    case 'request_triaged':
      return m.state === 'accepted' || m.state === 'declined'
        ? t(`activity.sentence.request_triaged_${m.state}`, { taskKey })
        : t('activity.sentence.request_triaged', { taskKey });
    case 'digest':
      return t('activity.sentence.digest');
  }
}

/** Where tapping an entry goes, or null when there is nothing more to see. Ids only ever travel as route params. */
export function activityTarget(projectId: string, a: Pick<Activity, 'type' | 'meta' | 'refId'>): Href | { file: string } | null {
  const { refId, meta } = a;
  switch (a.type) {
    case 'task_moved':
    case 'task_completed':
    case 'request_created':
    case 'request_triaged':
      return refId && meta.kind !== 'deletion' ? routes.task(projectId, refId) : null;
    case 'file_uploaded':
      return refId ? { file: refId } : null;
    case 'comment_added':
      if (!refId) return null;
      if (meta.threadKind === 'task' || meta.taskKey) return routes.task(projectId, refId);
      return isThread(meta.threadKind) ? routes.thread(projectId, meta.threadKind, refId) : null;
    case 'milestone_changes':
      return isMilestone(meta.milestone) ? routes.thread(projectId, 'milestone', meta.milestone satisfies MilestoneKey) : null;
    case 'digest':
      return routes.tasks('waiting');
    case 'milestone_approved':
      return null;
  }
}
