import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SiteFooter } from '@/features/home/SiteFooter';
import { StackHeader } from '@/features/home/StackHeader';
import { useOpen } from '@/features/home/useOpen';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, type Theme } from '@/theme';
import { Button, Card, GradientTitle, Icon, Logo, Reveal, Screen, SectionHeader, Text, type IconName } from '@/ui';

/** The website's About page: who we are, what we do, how we work, then a request. */
const WHAT: readonly { key: 'web' | 'video' | 'decks'; icon: IconName }[] = [
  { key: 'web', icon: 'globe' },
  { key: 'video', icon: 'film' },
  { key: 'decks', icon: 'presentation' },
];
const HOW: readonly { key: 'bilingual' | 'fast' | 'clear' | 'support'; icon: IconName }[] = [
  { key: 'bilingual', icon: 'globe' },
  { key: 'fast', icon: 'clock' },
  { key: 'clear', icon: 'board' },
  { key: 'support', icon: 'message' },
];

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 32 },
    hero: { gap: 16 },
    copy: { gap: 16 },
    section: { gap: 16 },
    list: { gap: 12 },
    item: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
    well: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border },
    itemText: { flex: 1, gap: 4 },
    cta: { gap: 12 },
    center: { textAlign: 'center' },
    actions: { gap: 12, marginTop: 4 },
  });

function Item({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  const s = useStyles(makeStyles);
  return (
    <Card style={s.item}>
      <View style={s.well} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Icon name={icon} size={22} />
      </View>
      <View style={s.itemText}>
        <Text variant="label">{title}</Text>
        <Text variant="small" muted>
          {body}
        </Text>
      </View>
    </Card>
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
          <View style={s.hero}>
            <Reveal>
              <Logo size={40} />
            </Reveal>
            <Reveal index={1}>
              <Text variant="small" muted>
                {t('about.eyebrow')}
              </Text>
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

          <View style={s.section}>
            <SectionHeader title={t('about.what.title')} subtitle={t('about.what.subtitle')} />
            <View style={s.list} accessibilityRole="list">
              {WHAT.map(({ key, icon }) => (
                <Item key={key} icon={icon} title={t(`about.what.items.${key}.title`)} body={t(`about.what.items.${key}.body`)} />
              ))}
            </View>
          </View>

          <View style={s.section}>
            <SectionHeader title={t('about.how.title')} />
            <View style={s.list} accessibilityRole="list">
              {HOW.map(({ key, icon }) => (
                <Item key={key} icon={icon} title={t(`about.how.items.${key}.title`)} body={t(`about.how.items.${key}.body`)} />
              ))}
            </View>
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
