import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { radii, space } from '@vizo/shared';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Touchable } from './Touchable';

export interface CardProps {
  children: ReactNode;
  /** soft blue glow rising from the bottom edge (the site's CTA card) */
  glow?: boolean;
  /** radius 28 instead of 24 */
  large?: boolean;
  /** false → no inner padding (media cards) */
  padded?: boolean;
  /** makes the whole card a ≥48dp button */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: radii.panel, overflow: 'hidden' },
    large: { borderRadius: radii.card },
    pad: { padding: space.xl },
    glow: { position: 'absolute', start: 0, end: 0, bottom: 0, height: '65%' },
  });

const GLOW_FROM = 'rgba(46,91,255,0)';

/** Panel: `fg@3%` fill, `fg@15%` hairline, radius 24–28. */
export function Card({ children, glow, large, padded = true, onPress, accessibilityLabel, accessibilityHint, testID, style }: CardProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const st = [s.card, large && s.large, padded && s.pad, style];
  const body = (
    <>
      {glow ? <LinearGradient pointerEvents="none" colors={[GLOW_FROM, c.glow]} style={s.glow} /> : null}
      {children}
    </>
  );
  return onPress ? (
    <Touchable onPress={onPress} accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint} testID={testID} style={st}>
      {body}
    </Touchable>
  ) : (
    <View accessibilityLabel={accessibilityLabel} testID={testID} style={st}>
      {body}
    </View>
  );
}
