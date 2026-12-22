import { Link, Stack } from 'expo-router';
import { Text, View } from 'react-native';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';

/** Unknown route (e.g. a malformed deep link). Plain RN primitives: it must render even if the UI kit is broken. */
export default function NotFound() {
  const { t } = useTranslation();
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: t('app.name'), headerStyle: { backgroundColor: c.bg }, headerTintColor: c.fg, headerShadowVisible: false }} />
      <View style={s.root}>
        <Text accessibilityRole="header" style={s.title}>
          {t('errors.notFound')}
        </Text>
        <Link href={routes.home()} accessibilityRole="link" style={s.link}>
          {t('tabs.home')}
        </Link>
      </View>
    </>
  );
}

const makeStyles = (t: Theme) => ({
  root: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 16, padding: 20, backgroundColor: t.c.bg },
  title: { color: t.c.fg, fontFamily: t.f.heading, fontSize: 20, lineHeight: 28, textAlign: 'center' as const },
  // 48dp touch target
  link: { color: t.c.fg, fontFamily: t.f.medium, fontSize: 14, minHeight: 48, paddingVertical: 14, paddingHorizontal: 20, borderWidth: 1, borderColor: t.c.border, borderRadius: 8, textAlign: 'center' as const },
});
