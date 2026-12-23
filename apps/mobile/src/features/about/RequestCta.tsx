import { StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { Button, Card, Text } from '@/ui';

const s = StyleSheet.create({
  cta: { gap: 12 },
  center: { textAlign: 'center' },
  button: { marginTop: 4 },
});

/** The closing call to action of the About and Services pages: one line and the request form, as on the site. */
export function RequestCta() {
  const { t } = useTranslation('site');
  const router = useRouter();
  return (
    <Card glow large style={s.cta}>
      <Text variant="h2" style={s.center}>
        {t('about.cta.title')}
      </Text>
      <Text variant="body" muted style={s.center}>
        {t('about.cta.body')}
      </Text>
      <Button icon="send" fullWidth onPress={() => router.push(routes.request())} style={s.button}>
        {t('cta.request')}
      </Button>
    </Card>
  );
}
