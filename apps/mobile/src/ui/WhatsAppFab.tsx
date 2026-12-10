import { StyleSheet } from 'react-native';
import { useTranslation } from '@/i18n';
import { openWhatsApp } from '@/lib/links';
import { useStyles, type Theme } from '@/theme';
import { Icon } from './Icon';
import { Touchable } from './Touchable';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    fab: {
      position: 'absolute',
      end: 16, // end side: right in EN, left in AR
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.whatsapp,
      elevation: 6,
      shadowColor: '#000',
      shadowOpacity: 0.3,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
    },
  });

/** 56dp #25d366 circle with the white WhatsApp glyph. `bottom` = distance above the screen edge (tab bar height + gap). */
export function WhatsAppFab({ bottom = 16 }: { bottom?: number }) {
  const { t } = useTranslation();
  const s = useStyles(makeStyles);
  return (
    <Touchable
      onPress={() => void openWhatsApp()}
      accessibilityLabel={t('a11y.whatsapp')}
      accessibilityHint={t('a11y.opensExternal')}
      style={[s.fab, { bottom }]}
    >
      <Icon name="whatsapp" size={28} color="#fff" />
    </Touchable>
  );
}
