import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SiteFooter } from '@/features/home/SiteFooter';
import { StackHeader } from '@/features/home/StackHeader';
import { useOpen } from '@/features/home/useOpen';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { Button, Card, GradientTitle, Logo, Reveal, Screen, Text } from '@/ui';

const s = StyleSheet.create({
  page: { gap: 32 },
  hero: { gap: 16 },
  copy: { gap: 16 },
  actions: { gap: 12 },
});

/** Root-stack screen (opened from Contact): who is behind Vizo, then the ways to get in touch. */
export default function AboutScreen() {
  const { t } = useTranslation('site');
  const router = useRouter();
  const open = useOpen();
  return (
    <>
      <StackHeader title={t('nav.about')} />
      <Screen edges={['bottom']}>
        <View style={s.page}>
          <View style={s.hero}>
            <Reveal>
              <Logo size={40} />
            </Reveal>
            <Reveal index={1}>
              <GradientTitle variant="title">{t('about.title')}</GradientTitle>
            </Reveal>
          </View>
          <Reveal index={2}>
            <Card large style={s.copy}>
              <Text variant="body">{t('about.p1')}</Text>
              <Text variant="body" muted>
                {t('about.p2')}
              </Text>
            </Card>
          </Reveal>
          <Reveal index={3} style={s.actions}>
            <Button variant="whatsapp" icon="whatsapp" fullWidth onPress={open.whatsapp}>
              {t('cta.whatsapp')}
            </Button>
            <Button variant="secondary" icon="mail" fullWidth onPress={open.mail}>
              {t('cta.email')}
            </Button>
            <Button variant="secondary" icon="send" fullWidth onPress={() => router.navigate(routes.projects())}>
              {t('cta.request')}
            </Button>
          </Reveal>
          <SiteFooter />
        </View>
      </Screen>
    </>
  );
}
