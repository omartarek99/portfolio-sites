import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { fonts } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme';

/** The "V" mark from the site (64 viewBox) + optional Poppins 500 wordmark. Never mirrored; wordmark is Latin in both languages. */
export function Logo({ size = 28, wordmark, color }: { size?: number; wordmark?: boolean; color?: string }) {
  const { c } = useTheme();
  const { t } = useTranslation();
  const tint = color ?? c.fg;
  return (
    <View style={s.row} accessible accessibilityRole="image" accessibilityLabel={t('a11y.logo')}>
      <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Path d="M8 10h13l17 44H25zM50 10h5.5L34 54h-4z" fill={tint} />
      </Svg>
      {wordmark ? (
        <Text style={[s.word, { color: tint }]} maxFontSizeMultiplier={1.3} importantForAccessibility="no">
          {t('app.name')}
        </Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  word: { fontFamily: fonts.medium, fontSize: 18, lineHeight: 24, includeFontPadding: false },
});
