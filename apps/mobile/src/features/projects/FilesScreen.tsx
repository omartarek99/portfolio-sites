import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { useQueryClient } from '@tanstack/react-query';
import { milestoneLabelKey, space, type FileItem, type ProjectKind } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useApi } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { newId } from '@/lib/outbox';
import { qk, useFiles } from '@/lib/queries';
import { useActiveProject } from '@/lib/session';
import { pickFiles, uploadPicked, type PickedFile } from '@/lib/upload';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, EmptyState, ErrorState, Icon, ProgressBar, Skeleton, Text, Touchable, toast } from '@/ui';
import { FileThumb } from './FileThumb';
import { groupFiles, pickErrorKey, useOpenFile, type FileRow } from './files';

const THUMB = 56;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    root: { flex: 1 },
    top: { gap: space.md, paddingTop: space.md, paddingBottom: space.sm },
    header: { paddingTop: space.lg, paddingBottom: space.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
    body: { flex: 1, gap: 2 },
    meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
    version: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, borderWidth: 1, borderColor: c.border },
    ltr: { writingDirection: 'ltr' },
    upload: { gap: 8 },
    uploadHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    grow: { flex: 1 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    skel: { gap: space.md, paddingHorizontal: space.gutter, paddingTop: space.lg },
  });

type Upload = { id: string; file: PickedFile; progress: number; failed: boolean };

/** Pick → presign → PUT → api.addFile, several at once, each with its own progress and a retry when it fails. */
function useUploads(projectId: string) {
  const api = useApi();
  const qc = useQueryClient();
  const { t } = useTranslation(['projects', 'common']);
  const [list, setList] = useState<Upload[]>([]);
  const patch = (id: string, p: Partial<Upload>) => setList((l) => l.map((u) => (u.id === id ? { ...u, ...p } : u)));

  const run = useRef(async (u: Upload) => {
    patch(u.id, { progress: 0, failed: false });
    try {
      const ref = await uploadPicked(api, u.file, 'project', projectId, (progress) => patch(u.id, { progress }));
      const item = await api.addFile(projectId, ref);
      qc.setQueryData<FileItem[]>(qk.files(projectId), (old) => [item, ...(old ?? []).filter((f) => f.id !== item.id)]);
      void qc.invalidateQueries({ queryKey: qk.activity(projectId) });
      setList((l) => l.filter((x) => x.id !== u.id));
      haptics.success();
      toast.show(t('files.added', { name: u.file.name }), { tone: 'success' });
    } catch {
      patch(u.id, { failed: true });
    }
  }).current;

  const pick = async () => {
    try {
      const { files, rejected } = await pickFiles();
      if (rejected[0]) toast.show(t(`common:errors.${pickErrorKey(rejected[0].code)}`), { tone: 'error' });
      const added = files.map((file) => ({ id: newId(), file, progress: 0, failed: false }));
      setList((l) => [...l, ...added]);
      added.forEach((u) => void run(u));
    } catch {
      toast.show(t('common:errors.generic'), { tone: 'error' });
    }
  };

  return { list, pick, retry: (u: Upload) => void run(u), dismiss: (id: string) => setList((l) => l.filter((u) => u.id !== id)) };
}

const FileRowView = memo(function FileRowView({ file, onOpen }: { file: FileItem; onOpen: (f: FileItem) => void }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('projects');
  const fmt = useFmt();
  const from = t(`files.from.${file.uploadedBy}`);
  const size = fmt.bytes(file.size);
  const date = fmt.date(file.createdAt);
  const version = file.version > 1 ? t('files.version', { n: fmt.num(file.version) }) : null;
  return (
    <Touchable
      onPress={() => onOpen(file)}
      style={s.row}
      accessibilityLabel={[t('files.row', { name: file.name, from, size, date }), version].filter(Boolean).join(' ')}
    >
      <FileThumb file={file} size={THUMB} />
      <View style={s.body}>
        <Text variant="label" numberOfLines={2} style={s.ltr}>
          {file.name}
        </Text>
        <View style={s.meta}>
          {version ? (
            <View style={s.version}>
              <Text variant="xs">{version}</Text>
            </View>
          ) : null}
          <Text variant="xs" muted>
            {`${from} · ${size} · ${date}`}
          </Text>
        </View>
      </View>
      <Icon name="chevron-end" size={18} color={c.muted} />
    </Touchable>
  );
});

function UploadCard({ u, onRetry, onDismiss }: { u: Upload; onRetry: (u: Upload) => void; onDismiss: (id: string) => void }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('projects');
  const fmt = useFmt();
  const name = u.file.name;
  return (
    <Card style={s.upload} accessibilityLabel={u.failed ? t('files.uploadFailed', { name }) : t('files.progress', { name, pct: fmt.pct(u.progress * 100) })}>
      <View style={s.uploadHead}>
        <Icon name={u.failed ? 'alert' : 'upload'} size={20} color={u.failed ? c.danger : c.accent} />
        <Text variant="small" numberOfLines={1} style={s.grow}>
          {u.failed ? t('files.uploadFailed', { name }) : t('files.uploading', { name })}
        </Text>
      </View>
      {u.failed ? (
        <View style={s.actions}>
          <Button variant="secondary" icon="refresh" onPress={() => onRetry(u)} accessibilityLabel={t('files.retryFile', { name })}>
            {t('files.retry')}
          </Button>
          <Button variant="ghost" onPress={() => onDismiss(u.id)} accessibilityLabel={t('files.dismissFile', { name })}>
            {t('files.dismiss')}
          </Button>
        </View>
      ) : (
        <ProgressBar value={u.progress * 100} label={t('files.progress', { name, pct: fmt.pct(u.progress * 100) })} />
      )}
    </Card>
  );
}

const rowKey = (r: FileRow) => r.id;
const rowType = (r: FileRow) => r.kind;

function Files({ projectId, kind }: { projectId: string; kind: ProjectKind }) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation(['projects', 'common']);
  const q = useFiles(projectId);
  const open = useOpenFile(projectId);
  const up = useUploads(projectId);
  const rows = useMemo(() => groupFiles(q.data ?? []), [q.data]);

  const render = useCallback(
    ({ item }: ListRenderItemInfo<FileRow>) =>
      item.kind === 'file' ? (
        <FileRowView file={item.file} onOpen={open} />
      ) : (
        <View style={s.header}>
          <Text variant="label" muted accessibilityRole="header">
            {item.section === 'milestone' && item.milestone
              ? t(`milestone.${milestoneLabelKey(kind, item.milestone)}`)
              : t(item.section === 'mine' ? 'files.mine' : 'files.other')}
          </Text>
        </View>
      ),
    [open, kind, s.header, t],
  );

  const top = (
    <View style={s.top}>
      <Button icon="upload" variant="secondary" fullWidth onPress={() => void up.pick()}>
        {t('files.upload')}
      </Button>
      {up.list.map((u) => (
        <UploadCard key={u.id} u={u} onRetry={up.retry} onDismiss={up.dismiss} />
      ))}
    </View>
  );

  if (q.isPending) {
    return (
      <View style={[s.root, s.skel]} accessibilityLabel={t('common:state.loading')}>
        <Skeleton height={48} />
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={THUMB} />
        ))}
      </View>
    );
  }
  if (q.isError && !q.data) return <ErrorState title={t('files.loadFailed')} onRetry={() => void q.refetch()} />;

  return (
    <View style={s.root}>
      <FlashList
        data={rows}
        renderItem={render}
        keyExtractor={rowKey}
        getItemType={rowType}
        ListHeaderComponent={top}
        ListEmptyComponent={up.list.length ? null : <EmptyState icon="file" title={t('files.empty.title')} body={t('files.empty.body')} />}
        contentContainerStyle={{ paddingHorizontal: space.gutter, paddingBottom: space.xxl }}
        refreshing={q.isRefetching}
        onRefresh={() => void q.refetch()}
      />
    </View>
  );
}

/** Projects → Files: deliverables grouped by milestone, then the client's uploads; upload with progress and retry. */
export default function FilesScreen() {
  const project = useActiveProject();
  return project ? <Files key={project.id} projectId={project.id} kind={project.kind} /> : null;
}
