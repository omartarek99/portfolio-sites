import { useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { reloadApp, setLanguage, useTranslation } from '@/i18n';
import { usePrefs } from '@/lib/prefs';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';
import { Touchable } from './Touchable';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    hit: { alignItems: 'center', justifyContent: 'center' },
    disc: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised },
    code: { fontSize: 13, lineHeight: 18, includeFontPadding: false },
    ain: { fontSize: 18, lineHeight: 24, includeFontPadding: false },
  });

/** One header control: a 40dp disc in a 48dp touch target, so neighbours always sit 8dp apart. */
export function HeaderButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  const s = useStyles(makeStyles);
  return (
    <Touchable onPress={onPress} accessibilityLabel={label} style={s.hit}>
      <View style={s.disc}>{children}</View>
    </Touchable>
  );
}

/** Shows the theme a tap switches to. Tapping sets an explicit light/dark mode (leaves "system"). */
export function ThemeSwitch() {
  const { t } = useTranslation();
  const dark = useTheme().name === 'dark';
  return (
    <HeaderButton label={t(dark ? 'a11y.switchToLight' : 'a11y.switchToDark')} onPress={() => usePrefs.getState().set({ mode: dark ? 'light' : 'dark' })}>
      <Icon name={dark ? 'sun' : 'moon'} size={20} />
    </HeaderButton>
  );
}

/** Shows the language a tap switches to. Direction changes need a JS reload on Android; that's handled here. */
export function LangSwitch() {
  const { t } = useTranslation();
  const s = useStyles(makeStyles);
  const ar = useTheme().lang === 'ar';
  const busy = useRef(false);
  const onPress = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (await setLanguage(ar ? 'en' : 'ar')) await reloadApp();
    } finally {
      busy.current = false;
    }
  };
  return (
    <HeaderButton label={t(ar ? 'a11y.switchToEnglish' : 'a11y.switchToArabic')} onPress={() => void onPress()}>
      <Text variant="label" style={ar ? s.code : s.ain} maxFontSizeMultiplier={1} importantForAccessibility="no">
        {ar ? 'EN' : 'ع'}
      </Text>
    </HeaderButton>
  );
}
