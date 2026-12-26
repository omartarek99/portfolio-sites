import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { PRICES } from '@vizo/shared';
import { SiteFooter } from '@/features/home/SiteFooter';
import { StackHeader } from '@/features/home/StackHeader';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { GradientTitle, Reveal, Screen, SectionHeader, Text, Touchable } from '@/ui';
import { PriceCard } from './PriceCard';

const s = StyleSheet.create({
  page: { gap: 40 },
  intro: { gap: 12 },
  group: { gap: 20 },
  other: { alignItems: 'center' },
  center: { textAlign: 'center' },
  link: { justifyContent: 'center', paddingHorizontal: 12 },
  underline: { textDecorationLine: 'underline' },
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
              <SectionHeader center level={3} title={t(`pricing.${group}.title`)} subtitle={t(`pricing.${group}.body`)} />
              {plans.map(({ id, ...plan }) => {
                // TypeScript can't pair a plan with its own group; the smoke test fails on any missing key.
                const key = `pricing.${group}.plans.${id}` as 'pricing.websites.plans.simple';
                return (
                  <PriceCard
                    key={id}
                    {...plan}
                    monthly={monthly}
                    name={t(`${key}.name`)}
                    body={t(`${key}.body`)}
                    onPress={() => router.push(routes.requestPlan(`${group}.${id}`))}
                  />
                );
              })}
            </View>
          ))}

          <View style={s.other}>
            <Text variant="body" muted style={s.center}>
              {t('pricing.other')}
            </Text>
            <Touchable accessibilityRole="link" accessibilityLabel={t('pricing.otherLink')} onPress={() => router.push(routes.request())} style={s.link}>
              <Text variant="label" style={s.underline}>
                {t('pricing.otherLink')}
              </Text>
            </Touchable>
          </View>
          <SiteFooter />
        </View>
      </Screen>
    </>
  );
}
