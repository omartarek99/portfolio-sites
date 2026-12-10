import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SERVICE_CARDS } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Card, Icon, Text } from '@/ui';
import { useWeeks } from './useWeeks';

export type ServiceCardData = (typeof SERVICE_CARDS)[number];

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    well: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border },
    text: { flex: 1, gap: 4 },
    time: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  });

/** One service as a tappable card → its detail screen. `timeline` adds the typical duration (Services tab). */
export const ServiceCard = memo(function ServiceCard({ card, timeline }: { card: ServiceCardData; timeline?: boolean }) {
  const { t } = useTranslation('services');
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const router = useRouter();
  const weeks = useWeeks()(card.weeks);
  const name = t(`items.${card.slug}.name`);
  const short = t(`items.${card.slug}.short`);
  return (
    <Card onPress={() => router.push(routes.service(card.slug))} accessibilityLabel={`${name}. ${short}${timeline ? `. ${weeks}` : ''}`}>
      <View style={s.row}>
        <View style={s.well}>
          <Icon name={card.icon} size={24} />
        </View>
        <View style={s.text}>
          <Text variant="h3">{name}</Text>
          <Text variant="small" muted>
            {short}
          </Text>
          {timeline ? (
            <View style={s.time}>
              <Icon name="clock" size={16} color={c.muted} />
              <Text variant="small">{weeks}</Text>
            </View>
          ) : null}
        </View>
        <Icon name="chevron-end" size={20} color={c.muted} />
      </View>
    </Card>
  );
});
