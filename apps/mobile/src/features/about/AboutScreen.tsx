import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { WEBSITES } from '@vizo/shared';
import { SiteFooter } from '@/features/home/SiteFooter';
import { StackHeader } from '@/features/home/StackHeader';
import { useOpen } from '@/features/home/useOpen';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, type Theme } from '@/theme';
import { Button, Card, GradientTitle, Reveal, Screen, Text } from '@/ui';

/** The website's About page: who we are and three facts, what we do (numbered cards, the middle one inverted), how we work, then a request. */
const WHAT = ['web', 'video', 'decks'] as const;
const STATS = ['languages', 'projects', 'speed'] as const;
const HOW = ['bilingual', 'fast', 'clear', 'support'] as const;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 40 },
    section: { gap: 16 },
    pill: { alignSelf: 'flex-start', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    stats: { gap: 24 },
    card: { gap: 12, padding: 28, borderRadius: 40, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    lead: { backgroundColor: c.fg, borderColor: 'transparent' },
    top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    tag: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: c.fg },
    leadTag: { backgroundColor: c.bg },
    onLead: { color: c.bg },
    onLeadMuted: { color: c.bg, opacity: 0.7 },
    onTag: { color: c.bg },
    onLeadTag: { color: c.fg },
    cta: { gap: 12 },
    center: { textAlign: 'center' },
    actions: { gap: 12, marginTop: 4 },
  });

function Pill({ children }: { children: string }) {
  const s = useStyles(makeStyles);
  return (
    <View style={s.pill}>
      <Text variant="label">{children.toUpperCase()}</Text>
    </View>
  );
}

/** Root-stack screen (opened from Contact and Settings). */
export default function AboutScreen() {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const router = useRouter();
  const open = useOpen();
  return (
    <>
      <StackHeader title={t('nav.about')} />
      <Screen edges={['bottom']}>
        <View style={s.page}>
          <View style={s.section}>
            <Reveal>
              <Pill>{t('about.eyebrow')}</Pill>
            </Reveal>
            <Reveal index={1}>
              <GradientTitle variant="title">{t('about.title')}</GradientTitle>
            </Reveal>
            <Reveal index={2}>
              <Text variant="body" muted>
                {t('about.p1')}
              </Text>
            </Reveal>
            <Text variant="body" muted>
              {t('about.p2')}
            </Text>
          </View>

          <View style={s.stats}>
            {STATS.map((key) => {
              const value = key === 'projects' ? String(WEBSITES.length) : t(`about.stats.${key}.value`);
              return (
                <View key={key} accessible accessibilityLabel={`${value} ${t(`about.stats.${key}.label`)}`}>
                  <GradientTitle variant="title">{value}</GradientTitle>
                  <Text variant="small" muted>
                    {t(`about.stats.${key}.label`)}
                  </Text>
                </View>
              );
            })}
          </View>

          <View style={s.section}>
            <Pill>{t('about.what.title')}</Pill>
            {WHAT.map((key, i) => {
              const lead = i === 1;
              return (
                <View key={key} style={[s.card, lead && s.lead]}>
                  <View style={s.top}>
                    <Text variant="body" style={lead ? s.onLeadMuted : undefined} muted={!lead}>
                      0{i + 1}
                    </Text>
                    <View style={[s.tag, lead && s.leadTag]}>
                      <Text variant="small" style={lead ? s.onLeadTag : s.onTag}>
                        {t(`about.what.items.${key}.tag`)}
                      </Text>
                    </View>
                  </View>
                  <Text variant="h2" style={lead ? s.onLead : undefined}>
                    {t(`about.what.items.${key}.title`)}
                  </Text>
                  <Text variant="body" style={lead ? s.onLeadMuted : undefined} muted={!lead}>
                    {t(`about.what.items.${key}.body`)}
                  </Text>
                </View>
              );
            })}
          </View>

          <View style={s.section}>
            <Pill>{t('about.how.title')}</Pill>
            {HOW.map((key, i) => (
              <View key={key} style={s.card}>
                <Text variant="mono" muted>
                  0{i + 1}
                </Text>
                <Text variant="h3">{t(`about.how.items.${key}.title`)}</Text>
                <Text variant="small" muted>
                  {t(`about.how.items.${key}.body`)}
                </Text>
              </View>
            ))}
          </View>

          <Card glow large style={s.cta}>
            <Text variant="h2" style={s.center}>
              {t('about.cta.title')}
            </Text>
            <Text variant="body" muted style={s.center}>
              {t('about.cta.body')}
            </Text>
            <View style={s.actions}>
              <Button icon="send" fullWidth onPress={() => router.push(routes.request())}>
                {t('cta.request')}
              </Button>
              <Button variant="secondary" icon="mail" fullWidth onPress={open.mail}>
                {t('cta.email')}
              </Button>
            </View>
          </Card>
          <SiteFooter />
        </View>
      </Screen>
    </>
  );
}
