import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { TOUCH, radii, type Palette } from '@vizo/shared';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { Touchable, type TouchableProps } from './Touchable';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger' | 'whatsapp';

export interface ButtonProps extends Omit<TouchableProps, 'children' | 'style'> {
  children: ReactNode;
  variant?: ButtonVariant;
  /** leading icon (start side, mirrors with the layout) */
  icon?: IconName;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    base: {
      minHeight: TOUCH,
      paddingVertical: 10,
      paddingHorizontal: 20,
      borderRadius: radii.btn,
      borderWidth: 1,
      borderColor: 'transparent',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      alignSelf: 'flex-start',
    },
    full: { alignSelf: 'stretch' },
    // Site: primary = fg fill + bg text (white on dark, near-black on light).
    primary: { backgroundColor: c.fg, borderColor: c.fg },
    secondary: { borderColor: c.border },
    ghost: {},
    accent: { backgroundColor: c.accent, borderColor: c.accent },
    danger: { borderColor: c.danger },
    whatsapp: { backgroundColor: c.whatsapp, borderColor: c.whatsapp },
    off: { opacity: 0.5 },
    label: { flexShrink: 1, textAlign: 'center' },
  });

/** Label colour per variant. Danger is outlined (red text passes AA on both bgs; white-on-#ef4444 would not); WhatsApp green takes dark text. */
const ink = (c: Palette): Record<ButtonVariant, string> => ({
  primary: c.bg,
  secondary: c.fg,
  ghost: c.fg,
  accent: c.onAccent,
  danger: c.danger,
  whatsapp: '#0b0d14',
});

export function Button({ children, variant = 'primary', icon, loading, fullWidth, disabled, style, accessibilityState, ...p }: ButtonProps) {
  const s = useStyles(makeStyles);
  const color = ink(useTheme().c)[variant];
  const off = !!disabled || !!loading;
  return (
    <Touchable
      {...p}
      disabled={off}
      accessibilityState={{ busy: !!loading, ...accessibilityState }}
      style={[s.base, s[variant], fullWidth && s.full, disabled && s.off, style]}
    >
      {loading ? <ActivityIndicator size="small" color={color} /> : icon ? <Icon name={icon} size={20} color={color} /> : null}
      {typeof children === 'string' ? (
        <Text variant="label" color={color} style={s.label}>
          {children}
        </Text>
      ) : (
        children
      )}
    </Touchable>
  );
}
