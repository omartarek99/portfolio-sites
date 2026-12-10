import { StyleSheet, View } from 'react-native';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Card, Text } from '@/ui';

const STEPS = [1, 2, 3] as const;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    list: { gap: 12 },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
    num: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent },
    text: { flex: 1, gap: 4 },
  });

/** "From a message to finished work": the site's three steps (Services tab and every service detail). */
export function Steps() {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const fmt = useFmt();
  const { c } = useTheme();
  return (
    <View style={s.list} accessibilityRole="list">
      {STEPS.map((n) => (
        <Card key={n}>
          <View style={s.row} accessible accessibilityLabel={`${fmt.num(n)}. ${t(`steps.${n}.title`)}. ${t(`steps.${n}.body`)}`}>
            <View style={s.num}>
              <Text variant="label" color={c.onAccent} importantForAccessibility="no">
                {fmt.num(n)}
              </Text>
            </View>
            <View style={s.text}>
              <Text variant="label">{t(`steps.${n}.title`)}</Text>
              <Text variant="small" muted>
                {t(`steps.${n}.body`)}
              </Text>
            </View>
          </View>
        </Card>
      ))}
    </View>
  );
}
