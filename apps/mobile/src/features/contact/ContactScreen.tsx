import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CONTACT, HOURS } from '@vizo/shared';
import { SiteFooter } from '@/features/home/SiteFooter';
import { useOpen } from '@/features/home/useOpen';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, Divider, GradientTitle, Icon, Reveal, Screen, StatusChip, Text, Touchable, type IconName } from '@/ui';
import { clockLabel, dayLabel, openNow } from './hours';

/** +97477418054 → +974 7741 8054 (always Western digits: it is a phone number, not prose). */
const PHONE = CONTACT.tel.replace(/^\+974(\d{4})(\d{4})$/, '+974 $1 $2');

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
    info: { gap: 16 },
    infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    infoText: { flex: 1, alignItems: 'flex-start', gap: 4 },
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

/** Re-reads the clock every minute so "Open now" flips by itself while the tab stays mounted. */
function useNow(ms = 60_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

function Availability() {
  const { t } = useTranslation('contact');
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const fmt = useFmt();
  const status = openNow(useNow());
  const hm = (v: string) => fmt.digits(clockLabel(v, fmt.locale));
  // ponytail: assumes the working days are consecutive (Sun–Thu); list them individually if the schedule ever has a gap.
  const days = t('hours.days', { first: dayLabel(HOURS.days[0], fmt.locale), last: dayLabel(HOURS.days[HOURS.days.length - 1] ?? 0, fmt.locale) });
  return (
    <Card style={s.info}>
      <View style={s.infoRow}>
        <Icon name="message" size={22} color={c.fg} />
        <View style={s.infoText}>
          <Text variant="label">{t('reply.title')}</Text>
          <Text variant="small" muted>
            {t('reply.value')}
          </Text>
        </View>
      </View>
      <Divider />
      <View style={s.infoRow}>
        <Icon name="clock" size={22} color={c.fg} />
        <View style={s.infoText}>
          <Text variant="label">{t('hours.title')}</Text>
          <Text variant="small" muted>
            {`${days} · ${t('hours.range', { from: hm(HOURS.from), to: hm(HOURS.to) })}`}
          </Text>
          <StatusChip
            tone={status.open ? 'success' : 'neutral'}
            label={status.open ? t('hours.open', { time: hm(status.until) }) : t('hours.closed', { day: dayLabel(status.day, fmt.locale), time: hm(status.at) })}
          />
        </View>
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
            <ContactRow icon="mail" label={t('email.label')} detail={CONTACT.email} onPress={open.mail} />
          </Reveal>
          <Reveal index={4}>
            <ContactRow icon="phone" label={t('call.label')} detail={PHONE} onPress={() => open.call(t('call.failed'))} />
          </Reveal>
        </View>

        <Reveal index={5}>
          <Availability />
        </Reveal>

        <View style={s.rows}>
          <Button variant="secondary" icon="send" fullWidth onPress={() => router.push(routes.brief())}>
            {t('brief')}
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
