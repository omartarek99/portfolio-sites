import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { PRICES } from '@vizo/shared';
import { SiteFooter } from '@/features/home/SiteFooter';
import { StackHeader } from '@/features/home/StackHeader';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, GradientTitle, Icon, Reveal, Screen, Text } from '@/ui';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 24 },
    intro: { gap: 12 },
    card: { gap: 12 },
    priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    price: { fontSize: 44, lineHeight: 52 },
    cur: { color: c.accent },
    feature: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    featureText: { flex: 1 },
    center: { textAlign: 'center' },
  });

/** Root-stack screen: one-time prices in QAR per product. The PayPal buttons are placeholders until PayPal is linked. */
export default function PricingScreen() {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const router = useRouter();
  return (
    <>
      <StackHeader title={t('pricing.nav')} />
      <Screen edges={['bottom']}>
        <View style={s.page}>
          <View style={s.intro}>
            <Reveal>
              <GradientTitle variant="title">{t('pricing.title')}</GradientTitle>
            </Reveal>
            <Reveal index={1}>
              <Text variant="body" muted>
                {t('pricing.subtitle')}
              </Text>
            </Reveal>
          </View>

          {PRICES.map(({ id, qar }, i) => {
            const features = t(`pricing.items.${id}.features`, { returnObjects: true }) as unknown as string[];
            return (
              <Reveal key={id} index={i + 2}>
                <Card large style={s.card} accessibilityLabel={`${t(`pricing.items.${id}.name`)}, ${t('pricing.cur')} ${qar}, ${t('pricing.once')}`}>
                  <Text variant="h3">{t(`pricing.items.${id}.name`)}</Text>
                  <View style={s.priceRow}>
                    <Text variant="label" style={s.cur}>
                      {t('pricing.cur')}
                    </Text>
                    <Text variant="h2" style={s.price}>
                      {qar}
                    </Text>
                  </View>
                  <Text variant="small" muted>
                    {t('pricing.once')}
                  </Text>
                  {features.map((feature) => (
                    <View key={feature} style={s.feature}>
                      <Icon name="check" size={18} color={c.accent} />
                      <Text variant="small" style={s.featureText}>
                        {feature}
                      </Text>
                    </View>
                  ))}
                  {/* Placeholder until PayPal is linked: replace with the PayPal button for this product. */}
                  <Button variant="secondary" fullWidth disabled>
                    {t('pricing.pay')}
                  </Button>
                  <Text variant="small" muted style={s.center}>
                    {t('pricing.soon')}
                  </Text>
                </Card>
              </Reveal>
            );
          })}

          {(['free', 'help'] as const).map((key) => (
            <Card key={key} style={s.card}>
              <Text variant="label">{t(`pricing.${key}.title`)}</Text>
              <Text variant="small" muted>
                {t(`pricing.${key}.body`)}
              </Text>
            </Card>
          ))}

          <Button icon="send" fullWidth onPress={() => router.push(routes.request())}>
            {t('cta.request')}
          </Button>
          <SiteFooter />
        </View>
      </Screen>
    </>
  );
}
