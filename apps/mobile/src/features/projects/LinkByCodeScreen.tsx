import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { normalizeCode } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { session, useSession } from '@/lib/session';
import { useTheme } from '@/theme';
import { Icon, Text, Touchable } from '@/ui';
import { LinkEntry } from './LinkEntry';
import { useLinkProject, type LinkError } from './link';

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
});

/**
 * Deep link https://vizo.qa/p/AB12CD · vizo://p/AB12CD. The param is untrusted: it is normalised and validated
 * (linkByCode) before any request. Success → the Projects tab; failure → the entry form pre-filled, with the reason.
 */
export default function LinkByCodeScreen() {
  const { t } = useTranslation(['projects', 'common']);
  const { c } = useTheme();
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const param = useLocalSearchParams<{ code?: string | string[] }>().code;
  const raw = (typeof param === 'string' ? param : '').slice(0, 32);
  const { link } = useLinkProject();
  const [error, setError] = useState<LinkError | null>(null);

  useEffect(() => {
    let live = true;
    const open = () => router.replace(routes.project());
    // Already linked on this device: just switch to it (saves a rate-limited call).
    const known = useSession.getState().projects.find((p) => p.code === normalizeCode(raw));
    if (known) {
      session.setActive(known.id);
      open();
    } else {
      void link(raw).then((r) => live && (r.ok ? open() : setError(r.error)));
    }
    return () => {
      live = false;
    };
  }, [raw, link, router]);

  return (
    <View style={[styles.root, { paddingTop: top }]}>
      <View style={styles.bar}>
        <Touchable accessibilityLabel={t('common:a11y.close')} onPress={() => router.replace(routes.projects())}>
          <Icon name="close" size={24} color={c.fg} />
        </Touchable>
      </View>
      {error ? (
        <LinkEntry defaultCode={raw} initialError={error} onLinked={() => router.replace(routes.project())} />
      ) : (
        <View style={styles.center} accessibilityLiveRegion="polite">
          <ActivityIndicator color={c.accent} size="large" />
          <Text variant="body" muted>
            {t('link.opening')}
          </Text>
        </View>
      )}
    </View>
  );
}
