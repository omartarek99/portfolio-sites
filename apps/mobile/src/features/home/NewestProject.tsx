import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { NEWEST } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, Text } from '@/ui';
import { useOpen } from './useOpen';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    image: { width: '100%', aspectRatio: 1440 / 900, backgroundColor: c.surfaceRaised },
    body: { gap: 8, padding: 20 },
  });

/** The newest project as one glowing card on Home (the site shows it on its home page only). */
export function NewestProject() {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const { lang } = useTheme();
  const open = useOpen();
  const name = NEWEST.name[lang];
  return (
    <Card glow large padded={false} onPress={() => open.url(NEWEST.url)} accessibilityLabel={`${t('newest.label')}: ${name}. ${t('newest.explore')}`}>
      <Image source={{ uri: NEWEST.image }} style={s.image} contentFit="cover" transition={150} accessible={false} />
      <View style={s.body}>
        <Text variant="label">{t('newest.label')}</Text>
        <Text variant="h3">{name}</Text>
        <Text variant="small" muted>
          {t('newest.body')}
        </Text>
        <Button variant="secondary" icon="arrow-up-right" fullWidth onPress={() => open.url(NEWEST.url)}>
          {t('newest.explore')}
        </Button>
      </View>
    </Card>
  );
}
