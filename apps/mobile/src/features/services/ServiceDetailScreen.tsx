import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SERVICE_CARDS } from '@vizo/shared';
import { StackHeader } from '@/features/home/StackHeader';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, EmptyState, GradientTitle, Icon, Reveal, Screen, SectionHeader, Text } from '@/ui';
import { Steps } from './Steps';
import { useWeeks } from './useWeeks';
import type { ServiceCardData } from './ServiceCard';

const BULLETS = [1, 2, 3, 4, 5] as const;

/** The website's service key for each app service, so the request form opens with it chosen. */
const SITE_SERVICE = { website: 'websites', 'web-app': 'websites', 'explainer-video': 'videos', presentation: 'presentations' } as const;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 32 },
    hero: { gap: 16 },
    well: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border },
    section: { gap: 12 },
    list: { gap: 12 },
    bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    grow: { flex: 1 },
    time: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    note: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    noteText: { flex: 1, gap: 4 },
    priceLink: { alignSelf: 'flex-start', marginTop: 8 },
  });

function Detail({ card }: { card: ServiceCardData }) {
  const { t } = useTranslation(['services', 'site']);
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const router = useRouter();
  const weeks = useWeeks()(card.weeks);
  const name = t(`items.${card.slug}.name`);
  return (
    <>
      <StackHeader title={name} />
      <Screen
        edges={['bottom']}
        footer={
          <Button fullWidth icon="send" onPress={() => router.push(routes.request(SITE_SERVICE[card.slug]))}>
            {t('detail.cta')}
          </Button>
        }
      >
        <View style={s.page}>
          <View style={s.hero}>
            <Reveal>
              <View style={s.well}>
                <Icon name={card.icon} size={28} />
              </View>
            </Reveal>
            <Reveal index={1}>
              <GradientTitle variant="title">{name}</GradientTitle>
            </Reveal>
            <Reveal index={2}>
              <Text variant="body" muted>
                {t(`items.${card.slug}.intro`)}
              </Text>
            </Reveal>
          </View>

          <View style={s.section}>
            <SectionHeader level={3} title={t('detail.included')} />
            <Card style={s.list}>
              {BULLETS.map((n) => (
                <View key={n} style={s.bullet} accessible accessibilityLabel={t(`items.${card.slug}.included.${n}`)}>
                  <Icon name="check-circle" size={20} color={c.success} />
                  <Text variant="body" style={s.grow}>
                    {t(`items.${card.slug}.included.${n}`)}
                  </Text>
                </View>
              ))}
            </Card>
          </View>

          <View style={s.section}>
            <SectionHeader level={3} title={t('detail.timeline')} />
            <Card style={s.section}>
              <View style={s.time}>
                <Icon name="clock" size={24} />
                <Text variant="h3" style={s.grow}>
                  {weeks}
                </Text>
              </View>
              <Text variant="small" muted>
                {t('detail.timelineNote')}
              </Text>
            </Card>
          </View>

          <View style={s.section}>
            <SectionHeader level={3} title={t('detail.process')} />
            <Steps />
          </View>

          <Card style={s.note}>
            <Icon name="info" size={22} />
            <View style={s.noteText}>
              <Text variant="label">{t('detail.price.title')}</Text>
              <Text variant="small" muted>
                {t('detail.price.body')}
              </Text>
              <Button variant="secondary" icon="chevron-end" onPress={() => router.push(routes.pricing())} style={s.priceLink}>
                {t('site:pricing.link')}
              </Button>
            </View>
          </Card>
        </View>
      </Screen>
    </>
  );
}

/** Route `services/[slug]`. The slug is untrusted (deep link): anything not in SERVICE_CARDS is the not-found state. */
export default function ServiceDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug?: string | string[] }>();
  const { t } = useTranslation('services');
  const router = useRouter();
  const id = Array.isArray(slug) ? slug[0] : slug;
  const card = SERVICE_CARDS.find((x) => x.slug === id);
  if (card) return <Detail card={card} />;
  return (
    <>
      <StackHeader title={t('detail.notFound.title')} />
      <Screen edges={['bottom']}>
        <EmptyState
          icon="layers"
          title={t('detail.notFound.title')}
          body={t('detail.notFound.body')}
          action={{ label: t('detail.notFound.action'), onPress: () => router.navigate(routes.services()) }}
        />
      </Screen>
    </>
  );
}
