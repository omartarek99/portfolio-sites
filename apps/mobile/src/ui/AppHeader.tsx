import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, type Theme } from '@/theme';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { HeaderButton, LangSwitch, ThemeSwitch } from './Switches';
import { OfflineBanner } from './States';

// react-native-web only: real backdrop blur. Native has nothing scrolling underneath an in-flow header, so a translucent
// fill is visually identical. ponytail: Android blur needs a BlurTargetView wrapper around the screens → add if the header ever overlaps content.
const WEB_BLUR = (Platform.OS === 'web' ? { backdropFilter: 'blur(12px)' } : null) as ViewStyle | null;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    bar: { backgroundColor: `${c.bg}b3`, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: `${c.fg}33` }, // bg@70%, hairline fg@20%
    // the end button's disc sits 4dp inside its touch target, so 4dp less padding lines it up with the page gutter
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, minHeight: 64, paddingStart: space.gutter, paddingEnd: space.gutter - 4 },
    actions: { flexDirection: 'row', alignItems: 'center' },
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
          <HeaderButton label={t('a11y.settings')} onPress={() => router.push(routes.settings())}>
            <Icon name="settings" size={20} />
          </HeaderButton>
        </View>
      </View>
      <OfflineBanner />
    </View>
  );
}
