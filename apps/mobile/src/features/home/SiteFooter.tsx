import { StyleSheet, View } from 'react-native';
import { SITE_URL } from '@vizo/shared';
import { useRouter } from 'expo-router';
import { routes } from '@/lib/routes';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme';
import { Divider, Icon, Logo, Text, Touchable, type IconName } from '@/ui';
import { useOpen } from './useOpen';

const s = StyleSheet.create({
  footer: { gap: 12, paddingTop: 8 },
  brand: { gap: 8, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { flex: 1, alignItems: 'flex-start' },
  heading: { paddingTop: 8 },
  services: { gap: 6 },
  ltr: { writingDirection: 'ltr' },
  legal: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8 },
  link: { justifyContent: 'center', paddingHorizontal: 4 },
});

function ContactRow({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { c } = useTheme();
  const { t } = useTranslation();
  return (
    <Touchable accessibilityRole="link" accessibilityLabel={label} accessibilityHint={t('a11y.opensExternal')} onPress={onPress} style={s.row}>
      <Icon name={icon} size={20} color={c.fg} />
      <View style={s.label}>
        <Text variant="label" style={s.ltr}>
          {label}
        </Text>
      </View>
      <Icon name="arrow-up-right" size={16} color={c.muted} />
    </Touchable>
  );
}

/** As on the website: logo + what we do, the services, contact (WhatsApp, email, Doha), rights, Privacy · Terms. */
export function SiteFooter() {
  const { t } = useTranslation('site');
  const { t: tc } = useTranslation();
  const open = useOpen();
  const router = useRouter();
  return (
    <View style={s.footer}>
      <Divider />
      <View style={s.brand}>
        <Logo wordmark />
        <Text variant="small" muted>
          {t('footer.about')}
        </Text>
      </View>
      <Text variant="label" style={s.heading}>
        {t('footer.services')}
      </Text>
      <View style={s.services}>
        {(['websites', 'videos', 'presentations', 'invitations', 'menus'] as const).map((k) => (
          <Touchable key={k} accessibilityRole="link" accessibilityLabel={t(`footer.items.${k}`)} onPress={() => router.navigate(routes.services())}>
            <Text variant="small" muted>
              {t(`footer.items.${k}`)}
            </Text>
          </Touchable>
        ))}
      </View>
      <ContactRow icon="whatsapp" label="WhatsApp" onPress={open.whatsapp} />
      <ContactRow icon="mail" label={t('footer.email')} onPress={open.mail} />
      <Text variant="small" muted>
        {t('footer.location')}
      </Text>
      <Text variant="xs" muted>
        {t('footer.rights')}
      </Text>
      <View style={s.legal}>
        {(['privacy', 'terms'] as const).map((k, i) => (
          <View key={k} style={s.legal}>
            {i > 0 ? (
              <Text variant="small" muted importantForAccessibility="no">
                ·
              </Text>
            ) : null}
            <Touchable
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
          </View>
        ))}
      </View>
    </View>
  );
}
