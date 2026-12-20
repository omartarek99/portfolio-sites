import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { radii } from '@vizo/shared';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { Touchable } from './Touchable';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** names the group for screen readers ("Theme") */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    group: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: radii.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    seg: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 6, borderRadius: radii.label },
    on: { backgroundColor: c.accent },
    label: { flexShrink: 1, textAlign: 'center' },
  });

/** Equal-width single-choice control (theme, language). Wraps long labels instead of clipping them. */
export function SegmentedControl<T extends string>({ options, value, onChange, accessibilityLabel, style }: SegmentedControlProps<T>) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={[s.group, style]}>
      {options.map((o) => {
        const on = o.value === value;
        const ink = on ? c.onAccent : c.fg;
        return (
          <Touchable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on, selected: on }}
            onPress={() => !on && onChange(o.value)}
            style={[s.seg, on && s.on]}
          >
            {o.icon ? <Icon name={o.icon} size={18} color={ink} /> : null}
            <Text variant="label" color={ink} style={s.label}>
              {o.label}
            </Text>
          </Touchable>
        );
      })}
    </View>
  );
}
