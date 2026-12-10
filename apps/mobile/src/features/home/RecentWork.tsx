import { memo, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { WEBSITES, space, type WebsiteWork } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Card, Icon, SectionHeader, Text } from '@/ui';

const st = StyleSheet.create({
  section: { gap: 16 },
  list: { marginHorizontal: -space.gutter },
  content: { paddingHorizontal: space.gutter },
  card: { width: 264 },
  body: { gap: 4, padding: 16 },
  visit: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  gap: { width: 12 },
});

const makeStyles = ({ c }: Theme) => StyleSheet.create({ image: { width: '100%', aspectRatio: 1440 / 900, backgroundColor: c.surfaceRaised } });

const Gap = () => <View style={st.gap} />;
const keyOf = (w: WebsiteWork) => w.id;

const WorkCard = memo(function WorkCard({ item, onVisit }: { item: WebsiteWork; onVisit: (id: string) => void }) {
  const { t } = useTranslation(['site', 'common']);
  const s = useStyles(makeStyles);
  const { c, lang } = useTheme();
  const name = item.name[lang];
  return (
    <Card
      padded={false}
      onPress={() => onVisit(item.id)}
      accessibilityLabel={`${name}. ${t('site:work.visit')}`}
      style={st.card}
    >
      <Image source={{ uri: item.image }} style={s.image} contentFit="cover" transition={150} recyclingKey={item.id} accessible={false} />
      <View style={st.body}>
        <Text variant="label" numberOfLines={1}>
          {name}
        </Text>
        <View style={st.visit}>
          <Text variant="small" muted>
            {t('site:work.visit')}
          </Text>
          <Icon name="arrow-up-right" size={14} color={c.muted} />
        </View>
      </View>
    </Card>
  );
});

/** "Recent work": the six real websites in a horizontal strip that bleeds to the screen edges. */
export function RecentWork() {
  const { t } = useTranslation(['site', 'home']);
  const router = useRouter();
  const visit = useCallback((id: string) => router.push(routes.site(id)), [router]);
  const renderItem = useCallback(({ item }: { item: WebsiteWork }) => <WorkCard item={item} onVisit={visit} />, [visit]);
  return (
    <View style={st.section}>
      <SectionHeader
        title={t('site:work.title')}
        subtitle={t('site:work.subtitle')}
        action={{ label: t('home:work.all'), onPress: () => router.navigate(routes.services()) }}
      />
      <FlashList
        horizontal
        data={WEBSITES}
        renderItem={renderItem}
        keyExtractor={keyOf}
        ItemSeparatorComponent={Gap}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={st.content}
        style={st.list}
      />
    </View>
  );
}
