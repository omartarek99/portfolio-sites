import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SERVICE_CARDS } from '@vizo/shared';
import { SiteFooter } from '@/features/home/SiteFooter';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { Button, GradientTitle, Reveal, Screen, SectionHeader } from '@/ui';
import { ServiceCard } from './ServiceCard';
import { Steps } from './Steps';
import { WorkShowcase } from './WorkShowcase';

const s = StyleSheet.create({
  page: { gap: 48 },
  section: { gap: 12 },
});

/** Services tab: the four services (each opens its details), the real work, and how a project runs. */
export default function ServicesScreen() {
  const { t } = useTranslation(['services', 'site']);
  const router = useRouter();
  return (
    <Screen>
      <View style={s.page}>
        <View style={s.section}>
          <Reveal>
            <GradientTitle variant="title">{t('services:title')}</GradientTitle>
          </Reveal>
          <View style={s.section} accessibilityRole="list">
            {SERVICE_CARDS.map((card, i) => (
              <Reveal key={card.slug} index={i + 1}>
                <ServiceCard card={card} timeline />
              </Reveal>
            ))}
          </View>
        </View>

        <WorkShowcase />

        <View style={s.section}>
          <SectionHeader center title={t('site:steps.title')} />
          <Steps />
        </View>

        <View style={s.section}>
          <Button icon="send" fullWidth onPress={() => router.push(routes.request())}>
            {t('site:cta.request')}
          </Button>
          <Button variant="secondary" fullWidth onPress={() => router.push(routes.pricing())}>
            {t('site:pricing.link')}
          </Button>
        </View>

        <SiteFooter />
      </View>
    </Screen>
  );
}
