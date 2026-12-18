import { useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { PAGESPEED, SERVICE_CARDS, space } from '@vizo/shared';
import { HomeTerminal } from '@/features/home/HomeTerminal';
import { SiteFooter } from '@/features/home/SiteFooter';
import { SpeedScores } from '@/features/home/SpeedScores';
import { useOpen } from '@/features/home/useOpen';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { Button, Card, GradientTitle, Reveal, Screen, SectionHeader, Text } from '@/ui';
import { ServiceCard } from './ServiceCard';
import { Steps } from './Steps';
import { WorkShowcase } from './WorkShowcase';

const s = StyleSheet.create({
  page: { gap: 48 },
  hero: { gap: 20 },
  intro: { gap: 12 },
  cards: { gap: 12 },
  speed: { gap: 16 },
  center: { textAlign: 'center' },
  cta: { gap: 12, alignItems: 'center' },
});

/** Services tab: the four services, the real work, PageSpeed, the process, the intro terminal (moved here from Home, as on the site) and a nudge to request a project. */
export default function ServicesScreen() {
  const { t } = useTranslation(['services', 'site']);
  const router = useRouter();
  const open = useOpen();
  const { height } = useWindowDimensions();
  // The PageSpeed numbers count up when the card first scrolls into view (instantly under reduce-motion).
  const [seen, setSeen] = useState(false);
  const cardTop = useRef(Infinity);
  const check = (scrollY: number) => scrollY + height > cardTop.current + 80 && setSeen(true);

  return (
    <Screen scrollEventThrottle={100} onScroll={(e) => !seen && check(e.nativeEvent.contentOffset.y)}>
      <View style={s.page}>
        <View style={s.hero}>
          <View style={s.intro}>
            <Reveal>
              <GradientTitle variant="title">{t('services:title')}</GradientTitle>
            </Reveal>
            <Reveal index={1}>
              <Text variant="body" muted>
                {t('services:subtitle')}
              </Text>
            </Reveal>
          </View>
          <View style={s.cards} accessibilityRole="list">
            {SERVICE_CARDS.map((card, i) => (
              <Reveal key={card.slug} index={i + 2}>
                <ServiceCard card={card} timeline />
              </Reveal>
            ))}
          </View>
        </View>

        <WorkShowcase />

        <View
          onLayout={(e) => {
            cardTop.current = e.nativeEvent.layout.y + space.lg; // + the page's top padding
            check(0);
          }}
        >
          <Card large style={s.speed}>
            <Text variant="h3">{t('site:speed.title')}</Text>
            <Text variant="small" muted>
              {t('site:speed.body')}
            </Text>
            <SpeedScores start={seen} />
            <Button variant="secondary" icon="arrow-up-right" fullWidth onPress={() => open.url(PAGESPEED.reportUrl)}>
              {t('site:speed.report')}
            </Button>
          </Card>
        </View>

        <Card large style={s.cta}>
          <Text variant="h3" style={s.center}>
            {t('site:pricing.title')}
          </Text>
          <Text variant="small" muted style={s.center}>
            {t('site:pricing.subtitle')}
          </Text>
          <Button variant="secondary" icon="arrow-up-right" fullWidth onPress={() => router.push(routes.pricing())}>
            {t('site:pricing.link')}
          </Button>
        </Card>

        <View style={s.cards}>
          <SectionHeader center title={t('site:steps.title')} />
          <Steps />
        </View>

        <HomeTerminal />

        <Card glow large style={s.cta}>
          <Text variant="h2" style={s.center}>
            {t('site:cta.title')}
          </Text>
          <Text variant="body" muted style={s.center}>
            {t('site:cta.body')}
          </Text>
          <Button icon="send" fullWidth onPress={() => router.push(routes.request())}>
            {t('site:cta.request')}
          </Button>
        </Card>

        <SiteFooter />
      </View>
    </Screen>
  );
}
