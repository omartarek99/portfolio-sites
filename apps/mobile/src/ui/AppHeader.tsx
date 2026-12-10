import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, type Theme } from '@/theme';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { LangSwitch, ThemeSwitch } from './Switches';
import { OfflineBanner } from './States';
import { Touchable } from './Touchable';

// react-native-web only: real backdrop blur. Native has nothing scrolling underneath an in-flow header, so a translucent
// fill is visually identical. ponytail: Android blur needs a BlurTargetView wrapper around the screens → add if the header ever overlaps content.
const WEB_BLUR = (Platform.OS === 'web' ? { backdropFilter: 'blur(12px)' } : null) as ViewStyle | null;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    bar: { backgroundColor: `${c.bg}b3`, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: `${c.fg}33` }, // bg@70%, hairline fg@20%
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 56, paddingHorizontal: 16 },
    actions: { flexDirection: 'row', alignItems: 'center' },
    gear: { alignItems: 'center', justifyContent: 'center' },
  });

/** Tab-screen header: logo + wordmark (start), language / theme / settings (end), offline notice underneath. */
export function AppHeader() {
  const { t } = useTranslation();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const s = useStyles(makeStyles);
  return (
    <View style={[s.bar, WEB_BLUR, { paddingTop: top }]}>
      <View style={s.row}>
        <Logo wordmark />
        <View style={s.actions}>
          <LangSwitch />
          <ThemeSwitch />
          <Touchable onPress={() => router.push(routes.settings())} accessibilityLabel={t('a11y.settings')} style={s.gear}>
            <Icon name="settings" size={22} />
          </Touchable>
        </View>
      </View>
      <OfflineBanner />
    </View>
  );
}
