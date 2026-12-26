import { Platform, StyleSheet, View } from 'react-native';
import { fonts, isolate, usd } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useStyles, type Theme } from '@/theme';
import { Text, Touchable } from '@/ui';

const makeStyles = ({ c, rtl }: Theme) =>
  StyleSheet.create({
    card: {
      alignItems: 'center',
      paddingHorizontal: 24,
      paddingVertical: 32,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.card,
      ...(Platform.OS === 'web' ? { boxShadow: '0 4px 5px 1px rgba(11,13,20,0.08)' } : { elevation: 2 }),
    },
    cardOn: { backgroundColor: c.fg, borderColor: c.fg },
    center: { textAlign: 'center' },
    // Digits are Latin in both languages, so the price keeps its font (and left-to-right order) in Arabic.
    price: { fontFamily: fonts.extraBold, fontSize: 56, lineHeight: 72, letterSpacing: -1, writingDirection: 'ltr', textAlign: 'center' },
    button: { alignSelf: 'stretch', minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 20, paddingHorizontal: 16, borderRadius: 4, borderWidth: 3, borderColor: c.highlight },
    buttonOn: { borderColor: c.accent, backgroundColor: c.accent },
    buttonText: { fontFamily: rtl ? fonts.arSemibold : fonts.semibold, color: c.highlight, textAlign: 'center' },
    buttonTextOn: { color: c.onAccent },
    rule: { width: 100, height: 1, marginVertical: 24, backgroundColor: c.border },
    // On the inverted card, everything quieter than the name is its text colour at 80% or 30%.
    on: { color: c.bg },
    onMuted: { color: c.bg, opacity: 0.8 },
    ruleOn: { backgroundColor: c.bg, opacity: 0.3 },
  });

export interface PriceCardProps {
  name: string;
  body: string;
  min: number;
  max: number;
  plus: boolean;
  monthly: boolean;
  /** the middle package: inverted, with a solid button */
  featured: boolean;
  onPress: () => void;
}

/** One package, as on the site: name, large starting price, the upper end below it, a button, a rule, what it is for. */
export function PriceCard({ name, body, min, max, plus, monthly, featured, onPress }: PriceCardProps) {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const to = `${t('pricing.to', { max: isolate(`${usd(max)}${plus ? '+' : ''}`) })}${monthly ? ` ${t('pricing.month')}` : ''}`;
  return (
    <View style={[s.card, featured && s.cardOn]}>
      <View accessible accessibilityLabel={`${name}. ${isolate(usd(min))} ${to}`} style={{ alignItems: 'center' }}>
        <Text variant="h3" style={[s.center, featured && s.on]}>
          {name}
        </Text>
        <Text style={[s.price, featured && s.on]} maxFontSizeMultiplier={1.2}>
          {usd(min)}
        </Text>
        <Text variant="small" muted={!featured} style={[s.center, featured && s.onMuted]}>
          {to}
        </Text>
      </View>
      <Touchable onPress={onPress} accessibilityLabel={`${t('pricing.cta')}: ${name}`} style={[s.button, featured && s.buttonOn]}>
        <Text variant="label" style={[s.buttonText, featured && s.buttonTextOn]}>
          {t('pricing.cta')}
        </Text>
      </Touchable>
      <View style={[s.rule, featured && s.ruleOn]} />
      <Text variant="small" muted={!featured} style={[s.center, featured && s.onMuted]}>
        {body}
      </Text>
    </View>
  );
}
