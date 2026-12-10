import Svg, { Path } from 'react-native-svg';
import type { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '@/theme';
import { DIRECTIONAL, FILLED, ICONS, type IconName } from './icons';

export type { IconName };

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  /** undefined = auto (direction-aware icons mirror in RTL); true/false forces it */
  flip?: boolean;
  /** omit for decorative icons (hidden from screen readers); set when the icon is the only content */
  label?: string;
  style?: StyleProp<ViewStyle>;
}

const MIRROR: ViewStyle = { transform: [{ scaleX: -1 }] };

export function Icon({ name, size = 24, color, strokeWidth = 1.75, flip, label, style }: IconProps) {
  const t = useTheme();
  const tint = color ?? t.c.fg;
  const solid = FILLED[name];
  const mirror = flip ?? (t.rtl && DIRECTIONAL.has(name));
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={mirror ? [style, MIRROR] : style}
      accessible={!!label}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
    >
      <Path
        d={ICONS[name]}
        fill={solid ? tint : 'none'}
        stroke={solid === 'fill' ? 'none' : tint}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
