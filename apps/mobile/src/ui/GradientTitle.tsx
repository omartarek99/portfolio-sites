import type { ComponentType, ReactElement, ReactNode } from 'react';
import { Platform, View, type AccessibilityRole, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { TITLE_SKEW_DEG } from '@vizo/shared';
import { useTheme } from '@/theme';
import { Text, type TextProps } from './Text';

// The package ships a class type that React 19's JSX typing rejects; describe the few props we use.
type MaskedViewType = ComponentType<{
  maskElement: ReactElement;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessible?: boolean;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  androidRenderingMode?: 'software' | 'hardware';
  renderToHardwareTextureAndroid?: boolean;
}>;

// Loaded lazily so a missing native module degrades to a solid title instead of crashing every screen that imports the kit.
let masked: MaskedViewType | null | undefined;
const getMasked = (): MaskedViewType | null => {
  if (masked === undefined) {
    try {
      masked = (require('@react-native-masked-view/masked-view') as { default: MaskedViewType }).default;
    } catch {
      masked = null;
    }
  }
  return masked;
};

export interface GradientTitleProps extends Omit<TextProps, 'variant' | 'children' | 'color' | 'flat'> {
  children: string;
  /** 'h2' is the site's plain title: heading font, no skew. */
  variant?: 'hero' | 'title' | 'h2';
}

/**
 * The site's hero text: Anton/uppercase/skewed with a vertical `fg → fg@55%` gradient fill.
 * Native: gradient masked by the glyphs. Web (QA only): CSS background-clip:text. No masking available: solid colour.
 */
export function GradientTitle({ children, variant = 'hero', style, ...p }: GradientTitleProps) {
  const { c, rtl } = useTheme();
  const Mask = Platform.OS === 'web' ? null : getMasked();
  if (Platform.OS === 'web') {
    // react-native-web forwards these CSS properties; RN's TextStyle type doesn't know them.
    const clip = {
      backgroundImage: `linear-gradient(180deg, ${c.heroGradient[0]}, ${c.heroGradient[1]})`,
      backgroundClip: 'text',
      WebkitBackgroundClip: 'text',
      WebkitTextFillColor: 'transparent',
      color: 'transparent',
    } as TextStyle;
    return (
      <Text variant={variant} {...p} style={[clip, style]}>
        {children}
      </Text>
    );
  }
  if (!Mask) {
    return (
      <Text variant={variant} {...p} style={style}>
        {children}
      </Text>
    );
  }
  // Skew is applied once, on the container, so mask and gradient stay aligned; both texts are `flat`.
  return (
    <Mask
      accessible
      accessibilityRole="header"
      accessibilityLabel={children}
      // Default 'software' re-rasterises the mask on the CPU every frame it moves → scroll jank. Hardware + a cached
      // texture makes scrolling a static title a plain bitmap translate.
      androidRenderingMode="hardware"
      renderToHardwareTextureAndroid
      style={rtl || variant === 'h2' ? undefined : { transform: [{ skewX: `${TITLE_SKEW_DEG}deg` }] }}
      maskElement={
        <View>
          <Text variant={variant} flat color="#000" importantForAccessibility="no" {...p} style={style}>
            {children}
          </Text>
        </View>
      }
    >
      <LinearGradient colors={c.heroGradient} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }}>
        <Text variant={variant} flat style={[style, { opacity: 0 }]} importantForAccessibility="no-hide-descendants" {...p}>
          {children}
        </Text>
      </LinearGradient>
    </Mask>
  );
}
