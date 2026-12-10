import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { TOUCH } from '@vizo/shared';
import { haptics } from '@/lib/haptics';

export interface TouchableProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  /** light tap feedback on press (no-op where unsupported) */
  haptic?: boolean;
}

/** The one pressable: ≥48dp target, haptic tap, disabled/role semantics, pressed feedback. */
export function Touchable({ style, haptic = true, onPress, disabled, accessibilityRole = 'button', accessibilityState, ...p }: TouchableProps) {
  return (
    <Pressable
      {...p}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled: !!disabled, ...accessibilityState }}
      onPress={(e) => {
        if (haptic) haptics.tap();
        onPress?.(e);
      }}
      style={({ pressed }) => [{ minHeight: TOUCH, minWidth: TOUCH }, style, pressed && { opacity: 0.7 }]}
    />
  );
}
