import { useEffect, useRef, useState, type ComponentType, type ReactNode, type Ref } from 'react';
import { Animated, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import type { PagerViewProps, PagerViewOnPageSelectedEvent } from 'react-native-pager-view';
import { space } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useStyles, type Theme } from '@/theme';
import { Icon, Text, Touchable, useReducedMotion } from '@/ui';

interface PagerHandle {
  setPage(page: number): void;
  setPageWithoutAnimation(page: number): void;
}
type PagerComponent = ComponentType<PagerViewProps & { ref?: Ref<PagerHandle> }>;

// react-native-pager-view is native-only: its codegen import throws on react-native-web, so load it lazily and
// fall back to a plain paging ScrollView (web QA, or a build without the module).
// ponytail: the ScrollView fallback is LTR-only; the shipped Android build always has the pager (it is RTL-correct).
let Pager: PagerComponent | null | undefined;
const getPager = (): PagerComponent | null => {
  if (Pager === undefined) {
    try {
      Pager = (require('react-native-pager-view') as { default: PagerComponent }).default;
    } catch {
      Pager = null;
    }
  }
  return Pager;
};

export interface CarouselProps {
  count: number;
  /** page width ÷ height */
  aspect: number;
  /** One page's content. `near` = the page is within one swipe of the visible one: only then mount heavy content (images). */
  renderPage: (index: number, near: boolean) => ReactNode;
  /** Spoken for each page */
  pageLabel: (index: number) => string;
  /** Text between the arrows, e.g. "3 / 10" */
  counter: (index: number) => string;
  /** Rendered under the arrows for the current page */
  caption?: (index: number) => ReactNode;
}

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    root: { gap: 12 },
    fill: { flex: 1 },
    page: { flex: 1, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised },
    nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    arrow: { alignItems: 'center', justifyContent: 'center', borderRadius: 24, borderWidth: 1, borderColor: c.border },
    off: { opacity: 0.35 },
  });

/** The page's content pops up (grows and fades in) each time the page becomes the visible one. */
function Pop({ active, reduce, children }: { active: boolean; reduce: boolean; children: ReactNode }) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!active || reduce) return;
    v.setValue(0);
    Animated.spring(v, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }).start();
  }, [active, reduce, v]);
  const style = {
    flex: 1,
    opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }],
  };
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Snap-paged carousel with previous/next buttons (the arrows mirror in RTL; "next" is always toward the end side). */
export function Carousel({ count, aspect, renderPage, pageLabel, counter, caption }: CarouselProps) {
  const { t } = useTranslation('services');
  const s = useStyles(makeStyles);
  const reduce = useReducedMotion();
  const w = useWindowDimensions().width - 2 * space.gutter;
  const pager = useRef<PagerHandle>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const [index, setIndex] = useState(0);
  const Native = getPager();

  const go = (n: number) => {
    const to = Math.min(count - 1, Math.max(0, n));
    if (pager.current) reduce ? pager.current.setPageWithoutAnimation(to) : pager.current.setPage(to);
    else scroll.current?.scrollTo({ x: to * w, animated: !reduce });
    setIndex(to);
  };

  const pages = Array.from({ length: count }, (_, i) => (
    <View key={i} style={s.page} accessible accessibilityRole="image" accessibilityLabel={pageLabel(i)}>
      <Pop active={i === index} reduce={reduce}>
        {renderPage(i, Math.abs(i - index) <= 1)}
      </Pop>
    </View>
  ));

  return (
    <View style={s.root}>
      <View style={{ height: Math.round(w / aspect) }}>
        {Native ? (
          <Native ref={pager} style={s.fill} initialPage={0} pageMargin={12} onPageSelected={(e: PagerViewOnPageSelectedEvent) => setIndex(e.nativeEvent.position)}>
            {pages}
          </Native>
        ) : (
          <ScrollView
            ref={scroll}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / w))}
          >
            {pages.map((p) => (
              <View key={p.key} style={{ width: w }}>
                {p}
              </View>
            ))}
          </ScrollView>
        )}
      </View>
      <View style={s.nav}>
        <Touchable accessibilityLabel={t('carousel.prev')} disabled={index === 0} onPress={() => go(index - 1)} style={[s.arrow, index === 0 && s.off]}>
          <Icon name="chevron-start" size={22} />
        </Touchable>
        <Text variant="small" muted accessibilityLiveRegion="polite">
          {counter(index)}
        </Text>
        <Touchable accessibilityLabel={t('carousel.next')} disabled={index === count - 1} onPress={() => go(index + 1)} style={[s.arrow, index === count - 1 && s.off]}>
          <Icon name="chevron-end" size={22} />
        </Touchable>
      </View>
      {caption?.(index)}
    </View>
  );
}
