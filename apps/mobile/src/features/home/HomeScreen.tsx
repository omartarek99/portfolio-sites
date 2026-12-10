import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SERVICE_CARDS } from '@vizo/shared';
import { ServiceCard } from '@/features/services/ServiceCard';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useActiveProject } from '@/lib/session';
import { useStyles, type Theme } from '@/theme';
import { Button, Card, GradientTitle, Icon, Reveal, Screen, SectionHeader, Text, type IconName } from '@/ui';
import { HomeTerminal } from './HomeTerminal';
import { ProjectCard } from './ProjectCard';
import { RecentWork } from './RecentWork';
import { SiteFooter } from './SiteFooter';
import { SpeedScores } from './SpeedScores';
import { useOpen } from './useOpen';

const WHY: readonly { key: 'owner' | 'bilingual' | 'fast'; icon: IconName }[] = [
  { key: 'owner', icon: 'user' },
  { key: 'bilingual', icon: 'globe' },
  { key: 'fast', icon: 'clock' },
];

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 48 },
    hero: { gap: 16 },
    section: { gap: 16 },
    center: { textAlign: 'center' },
    cta: { gap: 12 },
    buttons: { gap: 12, marginTop: 4 },
    why: { gap: 20 },
    whyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
    well: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border },
    whyText: { flex: 1, gap: 2 },
    speed: { gap: 8 },
  });

export default function HomeScreen() {
  const { t } = useTranslation(['home', 'site']);
  const s = useStyles(makeStyles);
  const router = useRouter();
  const open = useOpen();
  const project = useActiveProject();
  const brief = () => router.push(routes.brief());

  return (
    <Screen>
      <View style={s.page}>
        <View style={s.hero}>
          <Reveal>
            <GradientTitle>{t('site:hero.title')}</GradientTitle>
          </Reveal>
          <Reveal index={1}>
            <Text variant="body" muted>
              {t('site:tagline')}
            </Text>
          </Reveal>
          <Reveal index={2}>
            <Button icon="send" onPress={brief}>
              {t('home:hero.cta')}
            </Button>
          </Reveal>
        </View>

        {project ? (
          <Reveal index={3}>
            <ProjectCard project={project} />
          </Reveal>
        ) : null}

        <Reveal index={project ? 4 : 3}>
          <Card glow large style={s.cta}>
            <Text variant="h2" style={s.center}>
              {t('site:cta.title')}
            </Text>
            <Text variant="body" muted style={s.center}>
              {t('site:cta.body')}
            </Text>
            <View style={s.buttons}>
              <Button variant="whatsapp" icon="whatsapp" fullWidth onPress={open.whatsapp}>
                {t('site:cta.whatsapp')}
              </Button>
              <Button variant="secondary" icon="mail" fullWidth onPress={open.mail}>
                {t('site:cta.email')}
              </Button>
              <Button variant="secondary" icon="send" fullWidth onPress={brief}>
                {t('site:cta.brief')}
              </Button>
            </View>
          </Card>
        </Reveal>

        <HomeTerminal />

        <View style={s.section}>
          <SectionHeader
            title={t('home:services.title')}
            subtitle={t('home:services.subtitle')}
            action={{ label: t('home:services.all'), onPress: () => router.navigate(routes.services()) }}
          />
          <View style={s.section} accessibilityRole="list">
            {SERVICE_CARDS.map((card) => (
              <ServiceCard key={card.slug} card={card} />
            ))}
          </View>
        </View>

        <RecentWork />

        <View style={s.section}>
          <SectionHeader center title={t('home:why.title')} />
          <Card large style={s.why}>
            {WHY.map(({ key, icon }) => (
              <View key={key} style={s.whyRow} accessible accessibilityLabel={`${t(`home:why.${key}.title`)}. ${t(`home:why.${key}.body`)}`}>
                <View style={s.well}>
                  <Icon name={icon} size={22} />
                </View>
                <View style={s.whyText}>
                  <Text variant="label">{t(`home:why.${key}.title`)}</Text>
                  <Text variant="small" muted>
                    {t(`home:why.${key}.body`)}
                  </Text>
                </View>
              </View>
            ))}
          </Card>
          <View style={s.speed}>
            <Text variant="label">{t('site:speed.title')}</Text>
            <Text variant="small" muted>
              {t('site:speed.body')}
            </Text>
          </View>
          <SpeedScores />
        </View>

        <SiteFooter />
      </View>
    </Screen>
  );
}
