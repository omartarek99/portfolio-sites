import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { DECK, DESERT, EXPLAINER, PAGESPEED, PRICES, WEBSITES, space } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useActiveProject } from '@/lib/session';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, GradientTitle, Icon, Reveal, Screen, Text } from '@/ui';
import { ProjectCard } from './ProjectCard';
import { SiteFooter } from './SiteFooter';
import { SpeedScores } from './SpeedScores';
import { useOpen } from './useOpen';

/** "03" style chapter numbers, as on the site. */
const pad = (n: number) => String(n).padStart(2, '0');
const CRAFTS = [
  { key: 'web', image: WEBSITES[0]!.image },
  { key: 'video', image: EXPLAINER.poster },
  { key: 'decks', image: DECK.slide(1) },
] as const;
const STEPS = ['bilingual', 'fast', 'clear', 'support'] as const;

const makeStyles = ({ c, f }: Theme) =>
  StyleSheet.create({
    page: { gap: 72 },
    chapter: { gap: 20 },
    scene: { marginHorizontal: -space.gutter, paddingHorizontal: space.gutter, paddingVertical: 72, gap: 20, alignItems: 'center', overflow: 'hidden' },
    center: { textAlign: 'center' },
    eyebrow: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 12 },
    dash: { width: 32, height: 1, backgroundColor: c.borderStrong },
    big: { fontSize: 34, lineHeight: 38 },
    marked: { color: c.accent },
    craft: { gap: 16 },
    tag: { alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, backgroundColor: c.fg },
    tagText: { color: c.bg },
    frame: { borderRadius: 24, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: 6 },
    shot: { width: '100%', aspectRatio: 16 / 10, borderRadius: 18, backgroundColor: c.surfaceRaised },
    play: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, alignItems: 'center', justifyContent: 'center' },
    playDot: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.9)' },
    work: { aspectRatio: 4 / 5, borderRadius: 32, overflow: 'hidden', backgroundColor: '#000' },
    workTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 },
    workBottom: { marginTop: 'auto', padding: 20, gap: 10 },
    white: { color: '#fff' },
    faintWhite: { color: 'rgba(255,255,255,0.8)' },
    pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: '#fff' },
    pillText: { color: '#000' },
    newBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', backgroundColor: 'rgba(0,0,0,0.6)' },
    newDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#f5c46b' },
    line: { borderStartWidth: 1, borderColor: c.border, marginStart: 6, gap: 40 },
    step: { paddingStart: 28, gap: 8 },
    dot: { position: 'absolute', start: -7, top: 10, width: 13, height: 13, borderRadius: 7, borderWidth: 2, borderColor: c.fg, backgroundColor: c.bg },
    num: { color: c.faint, fontFamily: f.title, fontSize: 56, lineHeight: 64 },
    rows: { borderTopWidth: 1, borderColor: c.border },
    row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8, paddingVertical: 24, borderBottomWidth: 1, borderColor: c.border },
    price: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    priceNum: { fontSize: 56, lineHeight: 64 },
    cur: { color: c.accent },
  });

/** Small numbered label above each chapter's title, no box: "02 — WHO WE ARE". */
function Eyebrow({ index, children }: { index: number; children: string }) {
  const s = useStyles(makeStyles);
  return (
    <View style={s.eyebrow}>
      <Text variant="mono" muted>
        {pad(index)}
      </Text>
      <View style={s.dash} />
      <Text variant="small" muted>
        {children.toUpperCase()}
      </Text>
    </View>
  );
}

/** The site's Purple Desert still behind the first and last chapters, melting into the page at the top and bottom. */
function Desert({ children }: { children: ReactNode }) {
  const s = useStyles(makeStyles);
  const { c, name } = useTheme();
  // Light mode: the site brightens the desert and lays a pale wash over it; a bg-coloured veil (8C ≈ 55%) does the same here.
  const veil = name === 'light' ? `${c.bg}8c` : 'transparent';
  return (
    <View style={s.scene}>
      <Image source={{ uri: DESERT }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      <LinearGradient colors={[c.bg, veil, veil, c.bg]} locations={[0, 0.2, 0.7, 1]} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

/** Home: the site's long scroll, in the same chapters (intro, who we are, crafts, proof, work, process, pricing, start). */
export default function HomeScreen() {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const { lang } = useTheme();
  const router = useRouter();
  const open = useOpen();
  const project = useActiveProject();
  const request = () => router.push(routes.request());

  return (
    <Screen>
      <View style={s.page}>
        <Desert>
          <Reveal>
            <GradientTitle style={s.center}>{t('hero.title')}</GradientTitle>
          </Reveal>
          <Reveal index={1}>
            <Text variant="body" style={s.center}>
              {t('hero.subtitle')}
            </Text>
          </Reveal>
          <Reveal index={2}>
            <Button icon="send" onPress={request}>
              {t('cta.request')}
            </Button>
          </Reveal>
        </Desert>

        {project ? <ProjectCard project={project} /> : null}

        <View style={s.chapter}>
          <Eyebrow index={2}>{t('home.chapters.manifesto')}</Eyebrow>
          <Text variant="title" style={s.big}>
            {/* Words wrapped in *stars* get the accent colour, like the site's blue words. */}
            {t('home.manifesto', { app: t('brand') })
              .split(/(\*[^*]+\*)/)
              .map((part, i) =>
                part.startsWith('*') ? (
                  <Text key={i} variant="title" style={[s.big, s.marked]}>
                    {part.slice(1, -1)}
                  </Text>
                ) : (
                  part
                ),
              )}
          </Text>
        </View>

        <View style={s.chapter}>
          <Eyebrow index={3}>{t('home.chapters.crafts')}</Eyebrow>
          {CRAFTS.map(({ key, image }, i) => (
            <View key={key} style={s.craft}>
              <Text style={s.num}>{pad(i + 1)}</Text>
              <View style={s.tag}>
                <Text variant="small" style={s.tagText}>
                  {t(`about.what.items.${key}.tag`)}
                </Text>
              </View>
              <GradientTitle variant="title">{t(`about.what.items.${key}.title`)}</GradientTitle>
              <Text variant="body" muted>
                {t(`about.what.items.${key}.body`)}
              </Text>
              <View style={s.frame}>
                <Image source={{ uri: image }} style={s.shot} contentFit="cover" accessible={false} />
                {key === 'video' ? (
                  <View style={s.play}>
                    <View style={s.playDot}>
                      <Icon name="play" size={24} color="#000" />
                    </View>
                  </View>
                ) : null}
              </View>
            </View>
          ))}
        </View>

        <View style={s.chapter}>
          <Eyebrow index={4}>{t('home.chapters.proof')}</Eyebrow>
          <GradientTitle variant="title">{t('speed.title')}</GradientTitle>
          <Text variant="body" muted>
            {t('speed.body')}
          </Text>
          <SpeedScores />
          <Button variant="secondary" icon="arrow-up-right" onPress={() => open.url(PAGESPEED.reportUrl)}>
            {t('speed.report')}
          </Button>
        </View>

        <View style={s.chapter}>
          <Eyebrow index={5}>{t('home.work.eyebrow')}</Eyebrow>
          <GradientTitle variant="title">{t('home.work.title')}</GradientTitle>
          <Text variant="body" muted>
            {t('home.work.subtitle')}
          </Text>
          {WEBSITES.map((w, i) => (
            <Card key={w.id} padded={false} onPress={() => router.push(routes.site(w.id))} accessibilityLabel={`${w.name[lang]}. ${t('work.visit')}`}>
              <View style={s.work}>
                <Image source={{ uri: w.image }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" recyclingKey={w.id} accessible={false} />
                <LinearGradient colors={['rgba(0,0,0,0.1)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.85)']} style={StyleSheet.absoluteFill} />
                <View style={s.workTop}>
                  <Text variant="mono" style={s.faintWhite}>
                    {pad(i + 1)} / {pad(WEBSITES.length)}
                  </Text>
                  {w.isNew ? (
                    <View style={s.newBadge}>
                      <View style={s.newDot} />
                      <Text variant="xs" style={s.white}>
                        {t('home.new')}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <View style={s.workBottom}>
                  <Text variant="title" style={s.white}>
                    {w.name[lang]}
                  </Text>
                  <Text variant="small" style={s.faintWhite} numberOfLines={4}>
                    {t(`work.items.${w.id}`)}
                  </Text>
                  <View style={s.pill}>
                    <Text variant="label" style={s.pillText}>
                      {t('work.visit')}
                    </Text>
                    <Icon name="arrow-up-right" size={16} color="#000" />
                  </View>
                </View>
              </View>
            </Card>
          ))}
        </View>

        <View style={s.chapter}>
          <Eyebrow index={6}>{t('home.chapters.process')}</Eyebrow>
          <GradientTitle variant="title">{t('about.how.title')}</GradientTitle>
          <View style={s.line}>
            {STEPS.map((key, i) => (
              <View key={key} style={s.step}>
                <View style={s.dot} />
                <Text style={s.num}>{pad(i + 1)}</Text>
                <Text variant="h3">{t(`about.how.items.${key}.title`)}</Text>
                <Text variant="body" muted>
                  {t(`about.how.items.${key}.body`)}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={s.chapter}>
          <Eyebrow index={7}>{t('home.pricing.eyebrow')}</Eyebrow>
          <GradientTitle variant="title">{t('pricing.title')}</GradientTitle>
          <View style={s.rows}>
            {PRICES.map(({ id, qar }) => (
              <View key={id} style={s.row} accessible accessibilityLabel={`${t(`pricing.items.${id}.name`)}, ${t('pricing.from')} ${t('pricing.cur')} ${qar}`}>
                <Text variant="h3">{t(`pricing.items.${id}.name`)}</Text>
                <View style={s.price}>
                  <Text variant="small" muted>
                    {t('pricing.from')} <Text variant="label" style={s.cur}>{t('pricing.cur')}</Text>
                  </Text>
                  <GradientTitle variant="title" style={s.priceNum}>{String(qar)}</GradientTitle>
                </View>
              </View>
            ))}
          </View>
          <Button variant="secondary" icon="chevron-end" onPress={() => router.push(routes.pricing())}>
            {t('home.pricing.cta')}
          </Button>
        </View>

        <Desert>
          <GradientTitle style={s.center}>{t('home.close.title')}</GradientTitle>
          <Text variant="body" style={s.center}>
            {t('cta.body')}
          </Text>
          <Button icon="send" onPress={request}>
            {t('cta.request')}
          </Button>
        </Desert>

        <SiteFooter />
      </View>
    </Screen>
  );
}
