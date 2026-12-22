import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RNWebView, { type WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { WEBSITES, space } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { openExternal, sameSite } from '@/lib/links';
import { useTheme } from '@/theme';
import { StackHeader } from '@/features/home/StackHeader';
import { routes } from '@/lib/routes';
import { EmptyState, ErrorState, Icon, Screen, Text, Touchable } from '@/ui';

/**
 * Showcase sites open INSIDE the app. Only the six known portfolio sites can be loaded (looked up by id, never a raw URL
 * from a route param), and navigation stays in the WebView only while it stays on that site's own host. Anything else
 * (other domains, mailto:, tel:, wa.me) is handed to the OS so the viewer can't be turned into a general browser.
 */
// the lib's default generic (P = undefined) collapses the props to `never` under TS 6; pin it
const WebView = RNWebView<object>;
type WebView = RNWebView<object>;

export default function SiteViewerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const site = WEBSITES.find((w) => w.id === id);
  const { t } = useTranslation(['common', 'site']);
  const { c, lang } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const router = useRouter();
  const web = useRef<WebView>(null);
  const [nav, setNav] = useState({ canGoBack: false, title: '' });
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);

  // Android back walks the site's own history first, then closes the viewer.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!nav.canGoBack) return false;
      web.current?.goBack();
      return true;
    });
    return () => sub.remove();
  }, [nav.canGoBack]);

  const onShouldStart = useCallback(
    (r: ShouldStartLoadRequest) => {
      if (!site || sameSite(r.url, site.url) || r.url === 'about:blank') return true;
      void openExternal(r.url); // other sites / mailto / tel → the OS
      return false;
    },
    [site],
  );

  // Unknown id (a stale or mistyped link): same layout as an unknown service, with a way back.
  if (!site)
    return (
      <>
        <StackHeader title={t('common:app.name')} />
        <Screen edges={['bottom']}>
          <EmptyState icon="globe" title={t('common:errors.notFound')} action={{ label: t('common:tabs.home'), onPress: () => router.navigate(routes.home()) }} />
        </Screen>
      </>
    );
  const name = site.name[lang];
  const host = new URL(site.url).host;

  return (
    <View style={[styles.root, { paddingTop: top, paddingBottom: bottom }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.bar, { borderBottomColor: c.border }]}>
        <Touchable onPress={() => router.back()} accessibilityLabel={t('common:actions.close')} style={styles.btn}>
          <Icon name="close" size={22} />
        </Touchable>
        <View style={styles.title} accessible accessibilityRole="header">
          <Text variant="label" numberOfLines={1}>
            {name}
          </Text>
          <View style={styles.host}>
            <Icon name="lock" size={12} color={c.muted} />
            <Text variant="small" muted numberOfLines={1}>
              {host}
            </Text>
          </View>
        </View>
        <Touchable onPress={() => (setFailed(false), web.current?.reload())} accessibilityLabel={t('common:browser.reload')} style={styles.btn}>
          <Icon name="refresh" size={20} />
        </Touchable>
        <Touchable onPress={() => void openExternal(site.url)} accessibilityLabel={t('common:browser.openExternal')} style={styles.btn}>
          <Icon name="arrow-up-right" size={20} />
        </Touchable>
      </View>
      {progress < 1 && !failed ? (
        <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
          <View style={{ width: `${Math.max(progress, 0.05) * 100}%`, height: 2, backgroundColor: c.accent }} />
        </View>
      ) : null}
      {failed ? (
        <ErrorState title={t('common:browser.error')} onRetry={() => (setFailed(false), web.current?.reload())} style={styles.fill} />
      ) : (
        <WebView
          ref={web}
          source={{ uri: site.url }}
          style={[styles.fill, { backgroundColor: c.bg }]}
          originWhitelist={['https://*']}
          onShouldStartLoadWithRequest={onShouldStart}
          onNavigationStateChange={(n: WebViewNavigation) => setNav({ canGoBack: n.canGoBack, title: n.title })}
          onLoadProgress={(e: { nativeEvent: { progress: number } }) => setProgress(e.nativeEvent.progress)}
          onError={() => setFailed(true)}
          setSupportMultipleWindows={false}
          allowFileAccess={false}
          allowsBackForwardNavigationGestures
          mixedContentMode="never"
          pullToRefreshEnabled
          accessibilityLabel={nav.title || name}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth },
  btn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, alignItems: 'center' },
  host: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  track: { height: 2 },
  fill: { flex: 1 },
});
