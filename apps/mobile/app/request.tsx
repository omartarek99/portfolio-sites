import { Stack, useLocalSearchParams } from 'expo-router';
import { PortalScreen } from '@/features/projects/PortalScreen';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme';

/** "Request a project": the website's own request form (full form when signed in), for one service or package if given. */
export default function Request() {
  const { t } = useTranslation('site');
  const { c } = useTheme();
  const { service, plan } = useLocalSearchParams<{ service?: string; plan?: string }>();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('cta.request'), headerStyle: { backgroundColor: c.bg }, headerTintColor: c.fg }} />
      <PortalScreen path="/request" service={typeof service === 'string' ? service : undefined} plan={typeof plan === 'string' ? plan : undefined} />
    </>
  );
}
