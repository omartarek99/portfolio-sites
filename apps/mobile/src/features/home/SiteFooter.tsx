import { StyleSheet, View } from 'react-native';
import { CONTACT, SITE_URL } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme';
import { Divider, Icon, Logo, Text, Touchable, type IconName } from '@/ui';
import { useOpen } from './useOpen';

const s = StyleSheet.create({
  footer: { gap: 12, paddingTop: 8 },
  brand: { gap: 8, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { flex: 1, alignItems: 'flex-start' },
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

/** Logo + tagline, WhatsApp and email rows, rights line, Privacy · Terms. Sits at the end of Home, Services, Contact and About. */
export function SiteFooter() {
  const { t } = useTranslation('site');
  const { t: tc } = useTranslation();
  const open = useOpen();
  return (
    <View style={s.footer}>
      <Divider />
      <View style={s.brand}>
        <Logo wordmark />
        <Text variant="small" muted>
          {t('tagline')}
        </Text>
      </View>
      <ContactRow icon="whatsapp" label="Omar Tarek" onPress={open.whatsapp} />
      <ContactRow icon="mail" label={CONTACT.email} onPress={open.mail} />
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
