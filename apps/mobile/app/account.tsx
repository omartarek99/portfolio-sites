import { Stack } from 'expo-router';
import { PortalScreen } from '@/features/projects/PortalScreen';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme';

/** "Account settings": the website's own account page. Its link lives in the site header, which the app hides. */
export default function Account() {
  const { t } = useTranslation('settings');
  const { c } = useTheme();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('account.link'), headerStyle: { backgroundColor: c.bg }, headerTintColor: c.fg }} />
      <PortalScreen path="/account" />
    </>
  );
}
