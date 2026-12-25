import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { DECK, DESERT, EXPLAINER, PAGESPEED, WEBSITES, space } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useActiveProject } from '@/lib/session';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, GradientTitle, Icon, Reveal, Screen, Text, Touchable } from '@/ui';
import { ProjectCard } from './ProjectCard';
import { SiteFooter } from './SiteFooter';
import { SpeedScores } from './SpeedScores';
import { useOpen } from './useOpen';

/** What we make; each picture opens that service's screen, where its details live. */
const CRAFTS = [
  { key: 'web', slug: 'website', image: WEBSITES[0]!.image },
  { key: 'video', slug: 'explainer-video', image: EXPLAINER.poster },
  { key: 'decks', slug: 'presentation', image: DECK.slide(1) },
] as const;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: space.section },
    section: { gap: 20 },
    hero: { marginHorizontal: -space.gutter, paddingHorizontal: space.gutter, paddingVertical: 72, gap: 20, alignItems: 'center', overflow: 'hidden' },
    center: { textAlign: 'center' },
    buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
    craft: { gap: 12 },
    shot: { width: '100%', aspectRatio: 16 / 10, borderRadius: 24, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised },
    craftTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  });

/** Home, as on the website: the slogan, what we make and the speed scores. Work, prices and the team have their own screens. */
export default function HomeScreen() {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const { c, name } = useTheme();
  const router = useRouter();
  const open = useOpen();
  const project = useActiveProject();
  // Light mode: the site brightens the desert and lays a pale wash over it; a bg-coloured veil (8C ≈ 55%) does the same here.
  const veil = name === 'light' ? `${c.bg}8c` : 'transparent';

  return (
    <Screen>
      <View style={s.page}>
        <View style={s.hero}>
          <Image source={{ uri: DESERT }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
          <LinearGradient colors={[c.bg, veil, veil, c.bg]} locations={[0, 0.2, 0.7, 1]} style={StyleSheet.absoluteFill} />
          <Reveal>
            <GradientTitle style={s.center}>{t('hero.title')}</GradientTitle>
          </Reveal>
          <Reveal index={1}>
            <Text variant="body" style={s.center}>
              {t('hero.subtitle')}
            </Text>
          </Reveal>
          <Reveal index={2}>
            <View style={s.buttons}>
              <Button icon="send" onPress={() => router.push(routes.request())}>
                {t('cta.request')}
              </Button>
              <Button variant="secondary" onPress={() => router.navigate(routes.services())}>
                {t('cta.work')}
              </Button>
            </View>
          </Reveal>
        </View>

        {project ? <ProjectCard project={project} /> : null}

        <View style={s.section}>
          <GradientTitle variant="title">{t('home.crafts.title')}</GradientTitle>
          {CRAFTS.map(({ key, slug, image }) => (
            <Touchable key={key} accessibilityRole="link" accessibilityLabel={t(`home.crafts.${key}`)} onPress={() => router.push(routes.service(slug))} style={s.craft}>
              <Image source={{ uri: image }} style={s.shot} contentFit="cover" accessible={false} />
              <View style={s.craftTitle}>
                <Text variant="h3">{t(`home.crafts.${key}`)}</Text>
                <Icon name="chevron-end" size={20} color={c.muted} />
              </View>
            </Touchable>
          ))}
        </View>

        <View style={s.section}>
          <GradientTitle variant="title">{t('speed.title')}</GradientTitle>
          <Text variant="body" muted>
            {t('speed.body')}
          </Text>
          <SpeedScores />
          <Button variant="secondary" icon="arrow-up-right" onPress={() => open.url(PAGESPEED.reportUrl)}>
            {t('speed.report')}
          </Button>
        </View>

        <SiteFooter />
      </View>
    </Screen>
  );
}
