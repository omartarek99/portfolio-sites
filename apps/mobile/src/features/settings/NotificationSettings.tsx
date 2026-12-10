import { StyleSheet, Switch, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isRetryable, type NotificationPrefs } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useApi } from '@/lib/api';
import { qk, useNotifPrefs } from '@/lib/queries';
import { useStyles, useTheme, type Theme } from '@/theme';
import { ErrorState, SegmentedControl, Skeleton, Text, toast, Touchable } from '@/ui';

const LEVELS = ['all', 'mentions', 'none'] as const;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    box: { gap: 16 },
    toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
    grow: { flex: 1, gap: 2 },
    skel: { gap: 12 },
    line: { height: StyleSheet.hairlineWidth, backgroundColor: c.border },
  });

function ToggleRow({ title, body, value, onChange }: { title: string; body: string; value: boolean; onChange: (v: boolean) => void }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  return (
    // The whole row is the 48dp switch target; the native Switch is only the visual.
    <Touchable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={body}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={s.toggle}
    >
      <View style={s.grow}>
        <Text variant="label">{title}</Text>
        <Text variant="small" muted>
          {body}
        </Text>
      </View>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Switch value={value} trackColor={{ false: c.borderStrong, true: c.accent }} thumbColor="#ffffff" />
      </View>
    </Touchable>
  );
}

/**
 * Level + weekly digest + quiet hours for one project. Edits apply to the cache at once (optimistic) and roll back,
 * with a toast in our own words, if the save fails. Offline fails fast instead of queueing: a stale preference would
 * surprise the user later.
 */
export function NotificationSettings({ projectId }: { projectId: string }) {
  const { t } = useTranslation('settings');
  const { t: tc } = useTranslation('common');
  const s = useStyles(makeStyles);
  const fmt = useFmt();
  const api = useApi();
  const qc = useQueryClient();
  const key = qk.prefs(projectId);
  const q = useNotifPrefs(projectId);
  const save = useMutation({
    networkMode: 'always',
    mutationFn: (next: NotificationPrefs) => api.setPrefs(projectId, next),
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<NotificationPrefs>(key);
      qc.setQueryData(key, next);
      return { prev };
    },
    onError: (e, _next, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      toast.show(tc(isRetryable(e) ? 'errors.network' : 'errors.generic'), { tone: 'error' });
    },
  });

  const p = q.data;
  if (!p) {
    return q.isError ? (
      <ErrorState onRetry={() => void q.refetch()} />
    ) : (
      <View style={s.skel} accessibilityState={{ busy: true }}>
        <Skeleton height={44} />
        <Skeleton height={56} />
        <Skeleton height={56} />
      </View>
    );
  }
  const set = (patch: Partial<NotificationPrefs>) => save.mutate({ ...p, ...patch });
  return (
    <View style={s.box}>
      <View style={s.box}>
        <Text variant="label">{t('notifications.level')}</Text>
        <SegmentedControl
          accessibilityLabel={t('notifications.level')}
          value={p.level}
          onChange={(level) => set({ level })}
          options={LEVELS.map((value) => ({ value, label: t(`notifications.levels.${value}`) }))}
        />
        <Text variant="small" muted accessibilityLiveRegion="polite">
          {t(`notifications.levelHints.${p.level}`)}
        </Text>
      </View>
      <View style={s.line} />
      <ToggleRow title={t('notifications.digest.title')} body={t('notifications.digest.body')} value={p.digest} onChange={(digest) => set({ digest })} />
      <ToggleRow
        title={t('notifications.quiet.title')}
        body={t('notifications.quiet.body', { from: fmt.digits(p.quietHours.from), to: fmt.digits(p.quietHours.to) })}
        value={p.quietHours.enabled}
        onChange={(enabled) => set({ quietHours: { ...p.quietHours, enabled } })}
      />
    </View>
  );
}
