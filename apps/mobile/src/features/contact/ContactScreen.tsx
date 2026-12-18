import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SiteFooter } from '@/features/home/SiteFooter';
import { useOpen } from '@/features/home/useOpen';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, GradientTitle, Icon, Reveal, Screen, Text, Touchable, type IconName } from '@/ui';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 32 },
    intro: { gap: 12 },
    rows: { gap: 12 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    well: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border },
    wellWa: { backgroundColor: c.whatsapp, borderColor: c.whatsapp },
    text: { flex: 1, alignItems: 'flex-start', gap: 2 },
    ltr: { writingDirection: 'ltr' },
    about: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  });

function ContactRow({ icon, label, detail, onPress, whatsapp }: { icon: IconName; label: string; detail: string; onPress: () => void; whatsapp?: boolean }) {
  const { t } = useTranslation();
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  return (
    <Card large onPress={onPress} accessibilityLabel={`${label}. ${detail}`} accessibilityHint={t('a11y.opensExternal')}>
      <View style={s.row}>
        <View style={[s.well, whatsapp && s.wellWa]}>
          <Icon name={icon} size={28} color={whatsapp ? '#0b0d14' : c.fg} />
        </View>
        <View style={s.text}>
          <Text variant="h3">{label}</Text>
          <Text variant="small" muted style={s.ltr}>
            {detail}
          </Text>
        </View>
        <Icon name="arrow-up-right" size={20} color={c.muted} />
      </View>
    </Card>
  );
}

export default function ContactScreen() {
  const { t } = useTranslation('contact');
  const s = useStyles(makeStyles);
  const router = useRouter();
  const open = useOpen();
  return (
    <Screen>
      <View style={s.page}>
        <View style={s.intro}>
          <Reveal>
            <GradientTitle variant="title">{t('title')}</GradientTitle>
          </Reveal>
          <Reveal index={1}>
            <Text variant="body" muted>
              {t('subtitle')}
            </Text>
          </Reveal>
        </View>

        <View style={s.rows}>
          <Reveal index={2}>
            <ContactRow whatsapp icon="whatsapp" label={t('whatsapp.label')} detail={t('whatsapp.hint')} onPress={open.whatsapp} />
          </Reveal>
          <Reveal index={3}>
            <ContactRow icon="mail" label={t('email.label')} detail="Vizo" onPress={open.mail} />
          </Reveal>
        </View>

        <View style={s.rows}>
          <Button variant="secondary" icon="send" fullWidth onPress={() => router.push(routes.request())}>
            {t('request')}
          </Button>
          <Touchable accessibilityRole="link" accessibilityLabel={t('about')} onPress={() => router.push(routes.about())} style={s.about}>
            <Text variant="label">{t('about')}</Text>
            <Icon name="chevron-end" size={18} />
          </Touchable>
        </View>

        <SiteFooter />
      </View>
    </Screen>
  );
}
