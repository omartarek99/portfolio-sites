import { StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '@/i18n';
import { useOverview } from '@/lib/queries';
import { usePrefs } from '@/lib/prefs';
import { routes } from '@/lib/routes';
import { useActiveProject } from '@/lib/session';
import { useTheme } from '@/theme';
import { AppHeader, Badge, ScreenInsetContext, TabBar, TAB_BAR_HEIGHT, WhatsAppFab } from '@/ui';

const FAB_GAP = 12;
/** What scrolling content must leave free at its bottom so the FAB (56dp) never covers the last row. */
const FAB_CLEARANCE = FAB_GAP + 56 + 8;

function ProjectUnread({ id }: { id: string }) {
  const unread = useOverview(id).data?.project.unread;
  return <Badge count={(unread?.chat ?? 0) + (unread?.tasks ?? 0)} />;
}

/** Only mounts the overview query when a project is linked (no request for an empty id). */
function ProjectsBadge() {
  const id = useActiveProject()?.id;
  return id ? <ProjectUnread id={id} /> : null;
}

const renderBadge = (name: string) => (name === 'projects' ? <ProjectsBadge /> : null);

export default function TabsLayout() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  // '/' is this group's index; first launch goes through onboarding (language, value screen) first.
  if (!usePrefs((s) => s.onboarded)) return <Redirect href={routes.onboarding()} />;
  return (
    <ScreenInsetContext.Provider value={FAB_CLEARANCE}>
      <View style={styles.root}>
        <Tabs
          tabBar={(p) => <TabBar {...p} renderBadge={renderBadge} />}
          screenOptions={{ headerShown: true, header: () => <AppHeader />, sceneStyle: { backgroundColor: 'transparent' } }}
        >
          <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
          <Tabs.Screen name="services" options={{ title: t('tabs.services') }} />
          <Tabs.Screen name="projects" options={{ title: t('tabs.projects') }} />
          <Tabs.Screen name="contact" options={{ title: t('tabs.contact') }} />
        </Tabs>
        <WhatsAppFab bottom={TAB_BAR_HEIGHT + bottom + FAB_GAP} />
      </View>
    </ScreenInsetContext.Provider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
