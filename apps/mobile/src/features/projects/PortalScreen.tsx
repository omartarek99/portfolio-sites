import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import RNWebView, { type WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { PRICES, SITE_URL } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { openExternal, sameSite } from '@/lib/links';
import { useTheme } from '@/theme';
import { ErrorState } from '@/ui';

// the lib's default generic (P = undefined) collapses the props to `never` under TS 6; pin it
const WebView = RNWebView<object>;
type WebView = RNWebView<object>;

// The app already has its own header and tab bar, so the site's (and its WhatsApp button) are hidden inside the tab.
const HIDE_SITE_CHROME = `(function(){function a(){try{var r=document.head||document.documentElement;if(!r||document.getElementById('vz-app'))return;var s=document.createElement('style');s.id='vz-app';s.textContent='header,footer,a.fixed{display:none!important}';r.appendChild(s)}catch(e){}}setInterval(a,200)})();true;`;

/**
 * The Projects tab is the live client portal (login, milestones, messages), so the app and the website always show the
 * same data and features. Navigation stays on the site; anything else (WhatsApp, mail, other domains) goes to the OS.
 * The session cookie persists in the WebView, so clients stay logged in between launches.
 */
/** The website's service keys; anything else from a route param is dropped. */
const SITE_SERVICES = ['websites', 'videos', 'presentations', 'invitations', 'games', 'menus'];

/** The website's package names ("websites.business"), from the same list as the pricing screen. */
const SITE_PLANS: string[] = PRICES.flatMap((g) => g.plans.map((p) => `${g.id}.${p.id}`));

export function PortalScreen({ path = '/portal', service, plan }: { path?: '/portal' | '/request' | '/account'; service?: string; plan?: string }) {
  const { t } = useTranslation('common');
  const { c, lang } = useTheme();
  const web = useRef<WebView>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [failed, setFailed] = useState(false);
  const query = plan && SITE_PLANS.includes(plan) ? `?plan=${plan}` : service && SITE_SERVICES.includes(service) ? `?service=${service}` : '';
  const url = `${SITE_URL}${lang === 'ar' ? '/ar' : ''}${path}${query}`;

  // Only while this screen is in front: tabs stay mounted, and the portal must not eat Back on the other tabs.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!canGoBack) return false;
        web.current?.goBack();
        return true;
      });
      return () => sub.remove();
    }, [canGoBack]),
  );

  const onShouldStart = useCallback((r: ShouldStartLoadRequest) => {
    if (sameSite(r.url, SITE_URL) || r.url === 'about:blank') return true;
    void openExternal(r.url);
    return false;
  }, []);

  if (failed) return <ErrorState title={t('browser.error')} onRetry={() => setFailed(false)} style={styles.fill} />;
  return (
    <WebView
      ref={web}
      source={{ uri: url }}
      style={[styles.fill, { backgroundColor: c.bg }]}
      originWhitelist={['https://*']}
      onShouldStartLoadWithRequest={onShouldStart}
      onNavigationStateChange={(n: WebViewNavigation) => setCanGoBack(n.canGoBack)}
      onError={() => setFailed(true)}
      onHttpError={({ nativeEvent }) => nativeEvent.statusCode >= 500 && setFailed(true)}
      startInLoadingState
      renderLoading={() => (
        <View style={[styles.loading, { backgroundColor: c.bg }]}>
          <ActivityIndicator size="large" color={c.fg} accessibilityLabel={t('browser.loading')} />
        </View>
      )}
      injectedJavaScriptBeforeContentLoaded={HIDE_SITE_CHROME}
      sharedCookiesEnabled
      thirdPartyCookiesEnabled={false}
      setSupportMultipleWindows={false}
      allowFileAccess={false}
      mixedContentMode="never"
      pullToRefreshEnabled
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
