import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';
import { Touchable } from './Touchable';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.border, alignSelf: 'stretch' },
    head: { gap: 4 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    center: { alignItems: 'center' },
    centerText: { textAlign: 'center' },
    grow: { flex: 1 },
    action: { flexDirection: 'row', alignItems: 'center', gap: 4, justifyContent: 'center' },
  });

/** 1px hairline (`fg@15%`). */
export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const s = useStyles(makeStyles);
  return <View accessibilityElementsHidden importantForAccessibility="no" style={[s.divider, style]} />;
}

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  /** marketing screens centre their headings (the site does) */
  center?: boolean;
  /** 2 = site section heading (Poppins 600 30/36); 3 = in-app list heading */
  level?: 2 | 3;
  action?: { label: string; onPress: () => void };
}

export function SectionHeader({ title, subtitle, center, level = 2, action }: SectionHeaderProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const act = action ? (
    <Touchable onPress={action.onPress} accessibilityLabel={action.label} style={s.action}>
      <Text variant="label">{action.label}</Text>
      <Icon name="chevron-end" size={16} color={c.fg} />
    </Touchable>
  ) : null;
  return (
    <View style={[s.head, center && s.center]}>
      <View style={center ? undefined : s.row}>
        <Text variant={level === 2 ? 'h2' : 'h3'} accessibilityRole="header" style={center ? s.centerText : s.grow}>
          {title}
        </Text>
        {center ? null : act}
      </View>
      {subtitle ? (
        <Text variant="body" muted style={center ? s.centerText : undefined}>
          {subtitle}
        </Text>
      ) : null}
      {center ? act : null}
    </View>
  );
}
