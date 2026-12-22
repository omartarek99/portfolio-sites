import { createContext, useContext, useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useScrollToTop } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '@vizo/shared';
import { useStyles, type Theme } from '@/theme';

/** Extra bottom padding for scrolling content. The tab layout sets it so the WhatsApp FAB never covers the last row. */
export const ScreenInsetContext = createContext(0);

type Edge = 'top' | 'bottom';

export interface ScreenProps extends Omit<ScrollViewProps, 'children'> {
  children: ReactNode;
  /** false → plain View (use when the child is a FlashList/FlatList that scrolls itself) */
  scroll?: boolean;
  /** safe-area sides to pad. Default none: tab/stack headers and the tab bar already handle them. */
  edges?: Edge[];
  /** horizontal page gutter (20) */
  gutter?: boolean;
  /** pinned below the scroll area, above the bottom inset (primary CTAs) */
  footer?: ReactNode;
}

const makeStyles = (t: Theme) =>
  StyleSheet.create({
    root: { flex: 1 }, // background comes from the stack scene (one fill, no overdraw)
    gutter: { paddingHorizontal: space.gutter },
    footer: { paddingHorizontal: space.gutter, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.c.border, backgroundColor: t.c.bg },
  });

/** Page container: themed background, gutters, safe areas, keyboard-friendly scrolling. */
export function Screen({ children, scroll = true, edges = [], gutter = true, footer, contentContainerStyle, style, ...p }: ScreenProps) {
  const s = useStyles(makeStyles);
  const ins = useSafeAreaInsets();
  const fab = useContext(ScreenInsetContext);
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(ref as Parameters<typeof useScrollToTop>[0]); // tapping the tab you're already on scrolls back up
  const top = edges.includes('top') ? ins.top : 0;
  const bottom = edges.includes('bottom') ? ins.bottom : 0;
  return (
    <View style={[s.root, { paddingTop: top }]}>
      {scroll ? (
        <ScrollView
          ref={ref}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          {...p}
          style={style}
          contentContainerStyle={[gutter && s.gutter, { paddingTop: space.lg, paddingBottom: space.xxl + (footer ? 0 : bottom) + fab }, contentContainerStyle]}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, gutter && s.gutter, style]}>{children}</View>
      )}
      {footer ? <View style={[s.footer, { paddingBottom: space.lg + bottom }]}>{footer}</View> : null}
    </View>
  );
}
