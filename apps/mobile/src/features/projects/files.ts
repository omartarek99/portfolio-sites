import { useCallback } from 'react';
import { useRouter } from 'expo-router';
import { MILESTONE_KEYS, type FileItem, type MilestoneKey, type Resources } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { openExternal } from '@/lib/links';
import type { UploadErrorCode } from '@/lib/upload';
import { routes } from '@/lib/routes';
import { toast } from '@/ui';

export type Media = 'image' | 'video' | 'file';
export const mediaOf = (f: Pick<FileItem, 'type'>): Media =>
  f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : 'file';

export type FileRow =
  | { kind: 'header'; id: string; milestone?: MilestoneKey; section: 'milestone' | 'other' | 'mine' }
  | { kind: 'file'; id: string; file: FileItem };

const newest = (a: FileItem, b: FileItem) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0);

/**
 * Flat, header-interleaved rows for one FlashList: deliverables grouped by milestone (latest step first, newest file
 * first inside), deliverables without a step, then the client's own uploads.
 */
export function groupFiles(files: readonly FileItem[]): FileRow[] {
  const rows: FileRow[] = [];
  const section = (id: string, head: Omit<Extract<FileRow, { kind: 'header' }>, 'kind' | 'id'>, list: FileItem[]) => {
    if (!list.length) return;
    rows.push({ kind: 'header', id: `h:${id}`, ...head });
    for (const file of [...list].sort(newest)) rows.push({ kind: 'file', id: `f:${file.id}`, file });
  };
  const deliverables = files.filter((f) => f.kind === 'deliverable');
  for (const key of [...MILESTONE_KEYS].reverse()) {
    section(key, { section: 'milestone', milestone: key }, deliverables.filter((f) => f.milestoneKey === key));
  }
  section('other', { section: 'other' }, deliverables.filter((f) => !f.milestoneKey));
  section('mine', { section: 'mine' }, files.filter((f) => f.kind === 'upload'));
  return rows;
}

/** Images and videos open in the in-app viewer (pinned feedback lives there); everything else goes to the system via the allow-listed opener. */
export function useOpenFile(projectId: string) {
  const router = useRouter();
  const { t } = useTranslation('projects');
  return useCallback(
    (f: FileItem) => {
      if (mediaOf(f) !== 'file') router.push(routes.file(projectId, f.id));
      else void openExternal(f.url).then((ok) => ok || toast.show(t('files.openFailed'), { tone: 'error' }));
    },
    [router, projectId, t],
  );
}

/** `common:errors.*` key explaining why the picker refused a file. */
export const pickErrorKey = (code: UploadErrorCode) => (code === 'size' ? 'tooLarge' : code === 'type' ? 'badType' : 'tooMany') satisfies keyof Resources['common']['errors'];
