import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { radii } from '@vizo/shared';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { Touchable } from './Touchable';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    hit: { justifyContent: 'center' }, // 48dp touch area around a slimmer visual chip
    chip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 16, borderRadius: radii.btn, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    on: { backgroundColor: c.accent, borderColor: c.accent }, // site: selected = #2e5bff fill + white text, both themes
    off: { opacity: 0.5 },
  });

/** Selectable chip (service / budget / deadline pickers, filters). */
export function Chip({ label, selected, onPress, icon, disabled, accessibilityLabel, style }: ChipProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const ink = selected ? c.onAccent : c.fg;
  return (
    <Touchable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: !!selected }}
      style={[s.hit, style]}
    >
      <View style={[s.chip, selected && s.on, disabled && s.off]}>
        {icon ? <Icon name={icon} size={18} color={ink} /> : null}
        <Text variant="label" color={ink}>
          {label}
        </Text>
      </View>
    </Touchable>
  );
}
