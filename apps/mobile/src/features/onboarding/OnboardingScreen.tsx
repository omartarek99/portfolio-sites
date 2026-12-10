import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { fonts, type Locale } from '@vizo/shared';
import { reloadApp, setLanguage, useTranslation } from '@/i18n';
import { deviceLocale, usePrefs } from '@/lib/prefs';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, GradientTitle, Icon, Logo, Reveal, Screen, Text, Touchable, type IconName } from '@/ui';

const VALUE_ROWS: readonly { key: 'start' | 'track' | 'notify'; icon: IconName }[] = [
  { key: 'start', icon: 'send' },
  { key: 'track', icon: 'board' },
  { key: 'notify', icon: 'bell' },
];

// Each language names itself in its own script and font, whatever language the app is currently in.
const LANGS: readonly { code: Locale; font: string }[] = [
  { code: 'en', font: fonts.semibold },
  { code: 'ar', font: fonts.arSemibold },
];

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 24, paddingTop: 8 },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    cards: { gap: 16 },
    card: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    cardOn: { borderColor: c.accent },
    grow: { flex: 1, gap: 2 },
    rows: { gap: 12 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16 },
    well: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border },
    skip: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  });

/** Step 1 (no language chosen yet): two big cards. Tapping applies the language at once; a direction change reloads the app. */
function LanguageStep() {
  const { t } = useTranslation('onboarding');
  const s = useStyles(makeStyles);
  const suggested = deviceLocale();
  const busy = useRef(false);
  const pick = async (l: Locale) => {
    if (busy.current) return;
    busy.current = true;
    try {
      // Without a reload `prefs.lang` is set now and this screen swaps to step 2; with one, step 2 is what shows after it.
      if (await setLanguage(l)) await reloadApp();
    } finally {
      busy.current = false;
    }
  };
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={s.page}>
        <Reveal>
          <Logo wordmark size={32} />
        </Reveal>
        <Reveal index={1}>
          <GradientTitle variant="title">{t('language.title')}</GradientTitle>
        </Reveal>
        <View style={s.cards}>
          {LANGS.map(({ code, font }, i) => {
            const on = code === suggested;
            return (
              <Reveal key={code} index={i + 2}>
                <Card
                  large
                  onPress={() => void pick(code)}
                  accessibilityLabel={t(`language.${code}`)}
                  accessibilityHint={on ? t('language.suggested') : undefined}
                  style={on ? s.cardOn : undefined}
                >
                  <View style={s.card}>
                    <View style={s.grow}>
                      <Text variant="h2" style={{ fontFamily: font, writingDirection: code === 'ar' ? 'rtl' : 'ltr' }}>
                        {t(`language.${code}`)}
                      </Text>
                      {on ? (
                        <Text variant="small" muted>
                          {t('language.suggested')}
                        </Text>
                      ) : null}
                    </View>
                    <Icon name={on ? 'check-circle' : 'chevron-end'} size={24} />
                  </View>
                </Card>
              </Reveal>
            );
          })}
        </View>
      </View>
    </Screen>
  );
}

/** Step 2: what the app is for. No permission prompts here — notifications are asked for in context, later. */
function ValueStep() {
  const { t } = useTranslation(['onboarding', 'site', 'common']);
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const router = useRouter();
  const finish = () => {
    usePrefs.getState().set({ onboarded: true });
    router.replace(routes.home());
  };
  return (
    <Screen
      edges={['top', 'bottom']}
      footer={
        <Button fullWidth onPress={finish} icon="arrow-up-right">
          {t('onboarding:cta')}
        </Button>
      }
    >
      <View style={s.page}>
        <Reveal>
          <View style={s.top}>
            <Logo wordmark size={32} />
            <Touchable onPress={finish} accessibilityLabel={t('common:actions.skip')} style={s.skip}>
              <Text variant="label" muted>
                {t('common:actions.skip')}
              </Text>
            </Touchable>
          </View>
        </Reveal>
        <Reveal index={1}>
          <GradientTitle>{t('site:hero.title')}</GradientTitle>
        </Reveal>
        <Reveal index={2}>
          <Text variant="body" muted>
            {t('onboarding:value.subtitle')}
          </Text>
        </Reveal>
        <View style={s.rows} accessibilityRole="list">
          {VALUE_ROWS.map(({ key, icon }, i) => (
            <Reveal key={key} index={i + 3}>
              <Card padded={false}>
                <View style={s.row} accessible accessibilityLabel={`${t(`onboarding:value.${key}.title`)}. ${t(`onboarding:value.${key}.body`)}`}>
                  <View style={s.well}>
                    <Icon name={icon} size={24} color={c.fg} />
                  </View>
                  <View style={s.grow}>
                    <Text variant="h3">{t(`onboarding:value.${key}.title`)}</Text>
                    <Text variant="small" muted>
                      {t(`onboarding:value.${key}.body`)}
                    </Text>
                  </View>
                </View>
              </Card>
            </Reveal>
          ))}
        </View>
      </View>
    </Screen>
  );
}

export default function OnboardingScreen() {
  const lang = usePrefs((s) => s.lang);
  return lang === null ? <LanguageStep /> : <ValueStep />;
}
