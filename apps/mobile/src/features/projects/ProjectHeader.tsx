import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { Project, ProjectOverview } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { haptics } from '@/lib/haptics';
import { session, useSession, type LinkedProject } from '@/lib/session';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Badge, Button, Icon, ProgressRing, Sheet, Skeleton, StatusChip, Text, Touchable, toast, type Tone } from '@/ui';
import { LinkEntry } from './LinkEntry';

const TONE: Record<Project['status'], Tone> = { active: 'info', paused: 'warning', delivered: 'success' };

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    wrap: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
    col: { flex: 1, gap: 6 },
    titleBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 0, minWidth: 0 },
    title: { flexShrink: 1 },
    meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    code: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: c.border },
    codeText: { writingDirection: 'ltr', letterSpacing: 1 },
    ring: { alignItems: 'center', justifyContent: 'center' },
    badge: { position: 'absolute', top: -6, end: -6 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 12, borderWidth: 1, borderColor: c.border, paddingHorizontal: 16, paddingVertical: 8 },
    rowOn: { borderColor: c.accent },
    grow: { flex: 1 },
  });

/** Title (opens the project switcher), status, copyable code, progress ring and unread badge. */
export function ProjectHeader({ project, overview }: { project: LinkedProject; overview?: ProjectOverview }) {
  const { t } = useTranslation('projects');
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const projects = useSession((st) => st.projects);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);

  const p = overview?.project;
  const unread = (p?.unread.chat ?? 0) + (p?.unread.tasks ?? 0);
  const close = () => {
    setOpen(false);
    setAdding(false);
  };

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(project.code);
      haptics.success();
      toast.show(t('header.copied'));
    } catch {
      /* clipboard unavailable — nothing to tell the user */
    }
  };

  return (
    <View style={s.wrap}>
      <View style={s.col}>
        <Touchable
          onPress={() => setOpen(true)}
          hitSlop={10}
          style={s.titleBtn}
          accessibilityLabel={`${project.title}. ${t('header.switch')}`}
          accessibilityHint={t('header.switchHint')}
        >
          <Text variant="h3" numberOfLines={2} style={s.title}>
            {project.title}
          </Text>
          <Icon name="chevron-down" size={18} color={c.muted} />
        </Touchable>
        <View style={s.meta}>
          {p ? <StatusChip tone={TONE[p.status]} label={t(`header.status.${p.status}`)} /> : <Skeleton width={84} height={24} radius={12} />}
          <Pressable
            onPress={() => void copy()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('header.copyCode', { code: project.code })}
            style={s.code}
          >
            <Text variant="xs" style={s.codeText}>
              {project.code}
            </Text>
            <Icon name="copy" size={14} color={c.muted} />
          </Pressable>
        </View>
      </View>
      {p ? (
        <View style={s.ring}>
          <ProgressRing value={p.percentDone} size={52} stroke={5} />
          {unread > 0 ? <Badge count={unread} style={s.badge} /> : null}
        </View>
      ) : (
        <Skeleton width={52} height={52} radius={26} />
      )}

      <Sheet visible={open} onClose={close} title={t(adding ? 'header.addTitle' : 'header.switcherTitle')}>
        {adding ? (
          <LinkEntry compact onLinked={close} />
        ) : (
          <>
            {projects.map((x) => {
              const on = x.id === project.id;
              return (
                <Touchable
                  key={x.id}
                  accessibilityLabel={`${x.title}, ${x.code}${on ? `, ${t('header.current')}` : ''}`}
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    session.setActive(x.id);
                    close();
                  }}
                  style={[s.row, on && s.rowOn]}
                >
                  <View style={s.grow}>
                    <Text variant="label">{x.title}</Text>
                    <Text variant="xs" muted style={s.codeText}>
                      {x.code}
                    </Text>
                  </View>
                  {on ? <Icon name="check" size={20} color={c.accent} /> : null}
                </Touchable>
              );
            })}
            <Button variant="secondary" icon="plus" fullWidth onPress={() => setAdding(true)}>
              {t('header.addAnother')}
            </Button>
          </>
        )}
      </Sheet>
    </View>
  );
}
