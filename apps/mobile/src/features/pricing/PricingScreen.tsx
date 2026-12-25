import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { PRICES, priceRange } from '@vizo/shared';
import { SiteFooter } from '@/features/home/SiteFooter';
import { StackHeader } from '@/features/home/StackHeader';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { Button, Card, GradientTitle, Reveal, Screen, SectionHeader, Text } from '@/ui';

const s = StyleSheet.create({
  page: { gap: 40 },
  intro: { gap: 12 },
  group: { gap: 12 },
  card: { gap: 8 },
  price: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  range: { fontSize: 28, lineHeight: 36 },
});

/** Root-stack screen, same as the site's /pricing: website prices, then monthly maintenance. Prices appear on this screen only. */
export default function PricingScreen() {
  const { t } = useTranslation('site');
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

          {PRICES.map(({ id: group, monthly, plans }) => (
            <View key={group} style={s.group}>
              <SectionHeader level={3} title={t(`pricing.${group}.title`)} subtitle={t(`pricing.${group}.body`)} />
              {plans.map((plan) => {
                // TypeScript can't pair a plan with its own group; the smoke test fails on any missing key.
                const key = `pricing.${group}.plans.${plan.id}` as 'pricing.websites.plans.simple';
                const name = t(`${key}.name`);
                const body = t(`${key}.body`);
                const range = priceRange(plan);
                const per = monthly ? t('pricing.month') : '';
                return (
                  <Card key={plan.id} large style={s.card} accessibilityLabel={`${name}, ${range} ${per}. ${body}`}>
                    <Text variant="label">{name}</Text>
                    <View style={s.price}>
                      <Text variant="h2" style={s.range}>
                        {range}
                      </Text>
                      {monthly ? (
                        <Text variant="small" muted>
                          {per}
                        </Text>
                      ) : null}
                    </View>
                    <Text variant="small" muted>
                      {body}
                    </Text>
                  </Card>
                );
              })}
            </View>
          ))}

          <View style={s.intro}>
            <Text variant="body" muted>
              {t('pricing.other')}
            </Text>
            <Button icon="send" fullWidth onPress={() => router.push(routes.request())}>
              {t('pricing.cta')}
            </Button>
          </View>
          <SiteFooter />
        </View>
      </Screen>
    </>
  );
}
