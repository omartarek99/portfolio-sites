import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SiteFooter } from '@/features/home/SiteFooter';
import { StackHeader } from '@/features/home/StackHeader';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, type Theme } from '@/theme';
import { Button, GradientTitle, Reveal, Screen, Text } from '@/ui';

const VALUES = ['team', 'bilingual', 'clear'] as const;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 40 },
    section: { gap: 16 },
    card: { gap: 12, padding: 28, borderRadius: 40, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    lead: { backgroundColor: c.fg, borderColor: 'transparent' },
    onLead: { color: c.bg },
    onLeadMuted: { color: c.bg, opacity: 0.75 },
  });

/** Root-stack screen (opened from Contact and Settings), same as the site's About: who we are, then how we work. */
export default function AboutScreen() {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const router = useRouter();
  return (
    <>
      <StackHeader title={t('nav.about')} />
      <Screen edges={['bottom']}>
        <View style={s.page}>
          <View style={s.section}>
            <Reveal>
              <GradientTitle variant="title">{t('about.title')}</GradientTitle>
            </Reveal>
            <Reveal index={1}>
              <Text variant="body" muted>
                {t('about.body')}
              </Text>
            </Reveal>
            <Button icon="send" onPress={() => router.push(routes.request())}>
              {t('about.cta')}
            </Button>
          </View>

          <View style={s.section}>
            {VALUES.map((key, i) => {
              const lead = i === 1;
              return (
                <View key={key} style={[s.card, lead && s.lead]}>
                  <Text variant="h3" style={lead ? s.onLead : undefined}>
                    {t(`about.values.${key}.title`)}
                  </Text>
                  <Text variant="body" style={lead ? s.onLeadMuted : undefined} muted={!lead}>
                    {t(`about.values.${key}.body`)}
                  </Text>
                </View>
              );
            })}
          </View>

          <SiteFooter />
        </View>
      </Screen>
    </>
  );
}
