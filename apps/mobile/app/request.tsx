import { Stack } from 'expo-router';
import { PortalScreen } from '@/features/projects/PortalScreen';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme';

/** "Request a project": the website's own no-account enquiry form. */
export default function Request() {
  const { t } = useTranslation('site');
  const { c } = useTheme();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('cta.request'), headerStyle: { backgroundColor: c.bg }, headerTintColor: c.fg }} />
      <PortalScreen path="/request" />
    </>
  );
}
