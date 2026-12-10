import { StyleSheet, View } from 'react-native';
import { TopTabs } from 'expo-router/js-top-tabs';
import { ApiError } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useOverview } from '@/lib/queries';
import { useRealtime } from '@/lib/realtime';
import { useActiveProject, type LinkedProject } from '@/lib/session';
import { useTheme } from '@/theme';
import { Badge, OfflineBanner } from '@/ui';
import { LinkEntry } from '@/features/projects/LinkEntry';
import { ProjectHeader } from '@/features/projects/ProjectHeader';
import { useClearNotifications, usePushBoot } from '@/features/projects/usePush';

const styles = StyleSheet.create({ root: { flex: 1 } });

/**
 * Projects bottom tab. No linked project → the "Enter project code" entry. Otherwise: project header, offline notice and
 * five swipeable top tabs (Overview · Tasks · Chat · Files · Activity) acting on the active project.
 *
 * RTL: react-native-tab-view takes its direction from the navigation locale, which expo-router derives from
 * I18nManager.isRTL — the app forces that to match the language (and reloads), so the pager, the tab order and the
 * indicator all mirror natively. (Web QA renders LTR order: react-native-web's I18nManager never reports RTL.)
 */
export default function ProjectsLayout() {
  usePushBoot();
  const project = useActiveProject();
  return project ? <Linked project={project} /> : <LinkEntry />;
}

function Linked({ project }: { project: LinkedProject }) {
  const { t } = useTranslation('projects');
  const { c, f } = useTheme();
  useRealtime(project.id);
  useClearNotifications(project.id);
  const q = useOverview(project.id);

  // The token was rejected (expired / revoked): ask for the code again, pre-filled.
  if (q.error instanceof ApiError && q.error.code === 'unauthorized') {
    return <LinkEntry defaultCode={project.code} notice={t('entry.expired', { project: project.title })} />;
  }

  const unread = q.data?.project.unread;
  const tab = (name: 'overview' | 'tasks' | 'chat' | 'files' | 'activity', count = 0) => ({
    title: t(`tabs.${name}`),
    tabBarAccessibilityLabel: count ? t('tabs.withUnread', { name: t(`tabs.${name}`), count }) : undefined,
    tabBarBadge: count ? () => <Badge count={count} /> : undefined,
  });

  return (
    <View style={styles.root}>
      <ProjectHeader project={project} overview={q.data} />
      <OfflineBanner />
      <TopTabs
        screenOptions={{
          lazy: true,
          tabBarScrollEnabled: true,
          tabBarActiveTintColor: c.fg,
          tabBarInactiveTintColor: c.muted,
          tabBarPressColor: c.surfaceRaised,
          tabBarStyle: { backgroundColor: c.bg, elevation: 0, shadowOpacity: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
          tabBarItemStyle: { width: 'auto', minWidth: 72, minHeight: 48, paddingHorizontal: 14 },
          tabBarLabelStyle: { fontFamily: f.medium, fontSize: 14, textTransform: 'none' },
          tabBarIndicatorStyle: { backgroundColor: c.accent, height: 3, borderRadius: 2 },
          sceneStyle: { backgroundColor: 'transparent' },
        }}
      >
        <TopTabs.Screen name="index" options={tab('overview')} />
        <TopTabs.Screen name="tasks" options={tab('tasks', unread?.tasks)} />
        <TopTabs.Screen name="chat" options={tab('chat', unread?.chat)} />
        <TopTabs.Screen name="files" options={tab('files')} />
        <TopTabs.Screen name="activity" options={tab('activity')} />
      </TopTabs>
    </View>
  );
}
