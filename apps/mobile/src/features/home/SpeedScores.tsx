import { StyleSheet, View } from 'react-native';
import { PAGESPEED } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon, Text } from '@/ui';

const SCORES = [
  ['performance', PAGESPEED.performance],
  ['accessibility', PAGESPEED.accessibility],
  ['bestPractices', PAGESPEED.bestPractices],
  ['seo', PAGESPEED.seo],
] as const;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    tile: { flexGrow: 1, flexBasis: '45%', gap: 2, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  });

/** The four PageSpeed numbers (Home). */
export function SpeedScores() {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const fmt = useFmt();
  return (
    <View style={s.grid}>
      {SCORES.map(([key, score]) => (
        <View key={key} accessible accessibilityLabel={`${t(`speed.${key}`)}: ${fmt.num(score)}`} style={s.tile}>
          <View style={s.top}>
            <Text variant="h2" maxFontSizeMultiplier={1.3}>
              {fmt.num(score)}
            </Text>
            {score >= 90 ? <Icon name="check-circle" size={20} color={c.success} /> : null}
          </View>
          <Text variant="small" muted>
            {t(`speed.${key}`)}
          </Text>
        </View>
      ))}
    </View>
  );
}
