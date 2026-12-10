import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PAGESPEED } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon, Text, useReducedMotion } from '@/ui';

const SCORES = [
  ['performance', PAGESPEED.performance],
  ['accessibility', PAGESPEED.accessibility],
  ['bestPractices', PAGESPEED.bestPractices],
  ['seo', PAGESPEED.seo],
] as const;

// ponytail: the guide caps motion at 300 ms; a count-up needs a little longer to read as counting.
const COUNT_MS = 700;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    tile: { flexGrow: 1, flexBasis: '45%', gap: 2, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised },
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  });

/** 0 → 1 with an ease-out while `start` is true. Jumps straight to 1 under reduce-motion. */
function useCountUp(start: boolean) {
  const reduce = useReducedMotion();
  const [k, setK] = useState(0);
  useEffect(() => {
    if (!start || reduce) return;
    const t0 = Date.now();
    let id = 0;
    const tick = () => {
      const x = Math.min(1, (Date.now() - t0) / COUNT_MS);
      setK(1 - (1 - x) ** 3);
      if (x < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [start, reduce]);
  return reduce ? 1 : k;
}

/**
 * The four PageSpeed numbers. `start` undefined = static final values (Home); a boolean = count up once it turns true (Services).
 * Screen readers always get the final value, never a half-counted one.
 */
export function SpeedScores({ start }: { start?: boolean }) {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const fmt = useFmt();
  const k = useCountUp(!!start);
  const shown = start === undefined ? 1 : k;
  return (
    <View style={s.grid}>
      {SCORES.map(([key, score]) => (
        <View key={key} accessible accessibilityLabel={`${t(`speed.${key}`)}: ${fmt.num(score)}`} style={s.tile}>
          <View style={s.top}>
            <Text variant="h2" maxFontSizeMultiplier={1.3}>
              {fmt.num(Math.round(score * shown))}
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
