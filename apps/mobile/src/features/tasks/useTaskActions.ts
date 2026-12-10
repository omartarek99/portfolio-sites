/** Screen-facing wrapper around taskActions: offline guard, haptics, toasts (our own strings, never server text), upload flow. */
import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ChecklistItem, ErrorCode, FileRef, Task } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useApi } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useOnline } from '@/lib/network';
import { qk } from '@/lib/queryClient';
import { pickFiles, uploadPicked } from '@/lib/upload';
import { toast } from '@/ui';
import { reviewTask, toggleCheck } from './taskActions';
import { ltr, tickLock } from './taskLogic';

const errKey = (code: ErrorCode) =>
  code === 'offline' ? 'errors.offline' : code === 'forbidden' ? 'errors.forbidden' : code === 'conflict' ? 'errors.conflict' : code === 'rate_limited' ? 'errors.rateLimited' : 'errors.generic';

export type Busy = 'approve' | 'changes' | 'upload' | null;

export function useTaskActions(projectId: string) {
  const { t } = useTranslation(['tasks', 'common']);
  const fmt = useFmt();
  const qc = useQueryClient();
  const api = useApi();
  const online = useOnline();
  const [busy, setBusy] = useState<Busy>(null);
  const [ticking, setTicking] = useState<ReadonlySet<string>>(new Set());
  /** files the client sent from this sheet (AddFile has no task id, so the task itself doesn't list them) */
  const [sent, setSent] = useState<FileRef[]>([]);

  const oops = useCallback((code: ErrorCode) => toast.show(t(errKey(code)), { tone: 'error' }), [t]);
  const offline = useCallback(() => (online ? false : (oops('offline'), true)), [online, oops]);

  /** Tick / untick. Locked rows explain themselves instead of failing silently. */
  const toggle = useCallback(
    async (task: Task, item: ChecklistItem) => {
      if (tickLock(task, item)) return toast.show(t('checklist.locked'));
      if (ticking.has(item.id) || offline()) return;
      setTicking((s) => new Set(s).add(item.id));
      const r = await toggleCheck(qc, api, projectId, task.id, item.id, !item.done, item.done);
      setTicking((s) => {
        const n = new Set(s);
        n.delete(item.id);
        return n;
      });
      if (!r.ok) oops(r.code);
    },
    [t, ticking, offline, qc, api, projectId, oops],
  );

  const review = useCallback(
    async (task: Task, action: { action: 'approve' } | { action: 'changes'; note: string }) => {
      if (offline()) return false;
      setBusy(action.action);
      const r = await reviewTask(qc, api, projectId, task.id, action);
      setBusy(null);
      if (!r.ok) return oops(r.code), false;
      haptics.success();
      toast.show(t(action.action === 'approve' ? 'action.approved' : 'action.changesSent', { key: ltr(task.key) }), { tone: 'success' });
      return true;
    },
    [offline, qc, api, projectId, oops, t],
  );

  const upload = useCallback(
    async (task: Task) => {
      if (offline()) return;
      let picked;
      try {
        picked = await pickFiles();
      } catch {
        return oops('server');
      }
      const bad = picked.rejected[0];
      if (bad) toast.show(t(bad.code === 'size' ? 'common:errors.tooLarge' : bad.code === 'type' ? 'common:errors.badType' : 'common:errors.tooMany'), { tone: 'error' });
      if (!picked.files.length) return;
      setBusy('upload');
      const done: FileRef[] = [];
      for (const f of picked.files) {
        try {
          const ref = await uploadPicked(api, f, 'project', projectId);
          await api.addFile(projectId, { ...ref, milestoneKey: task.milestoneKey });
          done.push(ref);
        } catch {
          toast.show(t('action.uploadFailed', { name: f.name }), { tone: 'error' });
        }
      }
      setBusy(null);
      if (!done.length) return;
      setSent((s) => [...s, ...done]);
      void qc.invalidateQueries({ queryKey: qk.files(projectId) });
      haptics.success();
      toast.show(t('action.uploaded', { count: done.length, n: fmt.num(done.length) }), { tone: 'success' });
    },
    [offline, oops, t, api, projectId, qc, fmt],
  );

  return { busy, ticking, sent, toggle, approve: (task: Task) => review(task, { action: 'approve' }), requestChanges: (task: Task, note: string) => review(task, { action: 'changes', note }), upload };
}
