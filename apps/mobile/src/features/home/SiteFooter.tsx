import { StyleSheet, View } from 'react-native';
import { SITE_URL } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { Divider, Logo, Text, Touchable } from '@/ui';
import { useOpen } from './useOpen';

const s = StyleSheet.create({
  footer: { gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  legal: { flexDirection: 'row', gap: 16 },
  link: { justifyContent: 'center' },
});

/** As on the website: the logo, Doha, Privacy and Terms. The ways to reach us are on the Contact tab. */
export function SiteFooter() {
  const { t } = useTranslation('site');
  const { t: tc } = useTranslation();
  const open = useOpen();
  return (
    <View style={s.footer}>
      <Divider />
      <View style={s.row}>
        <Logo wordmark />
        <Text variant="small" muted>
          {t('footer.location')}
        </Text>
        <View style={s.legal}>
          {(['privacy', 'terms'] as const).map((k) => (
            <Touchable
              key={k}
              accessibilityRole="link"
              accessibilityLabel={t(`footer.${k}`)}
              accessibilityHint={tc('a11y.opensExternal')}
              onPress={() => open.url(`${SITE_URL}/legal/${k}`)}
              style={s.link}
            >
              <Text variant="small" muted>
                {t(`footer.${k}`)}
              </Text>
            </Touchable>
          ))}
        </View>
      </View>
    </View>
  );
}
