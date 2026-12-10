/** Header for the chat detail screens (thread, file viewer) + route-param validation they share. */
import { useRouter } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { routes } from '@/lib/routes';
import { session, useSession } from '@/lib/session';
import { useStyles, useTheme, type Theme } from '@/theme';
import { EmptyState, Icon, Text, Touchable } from '@/ui';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    bar: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingEnd: space.md, paddingStart: space.xs, paddingBottom: space.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border, backgroundColor: c.bg },
    back: { alignItems: 'center', justifyContent: 'center' },
    text: { flex: 1, paddingVertical: space.sm },
  });

export function DetailHeader({ title, subtitle, end }: { title: string; subtitle?: string; end?: ReactNode }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('common');
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingTop: top }]}>
      <Touchable
        onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.projects()))}
        accessibilityLabel={t('a11y.back')}
        style={s.back}
      >
        <Icon name="chevron-start" size={24} color={c.fg} />
      </Touchable>
      <View style={s.text}>
        <Text variant="label" numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="xs" muted numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {end}
    </View>
  );
}

/** Route params are untrusted: a string of 1–64 chars without control characters, or nothing. */
export const param = (v: string | string[] | undefined) =>
  typeof v === 'string' && v.length > 0 && v.length <= 64 && !/[\u0000-\u001f\u007f]/.test(v) ? v : undefined;

/** The project id from a detail route, if it is linked on this phone. Makes it the active project (tabs follow). */
export function useLinkedParam(raw: string | string[] | undefined) {
  const id = param(raw);
  const project = useSession((s) => s.projects.find((p) => p.id === id) ?? null);
  useEffect(() => {
    if (project && useSession.getState().activeId !== project.id) session.setActive(project.id);
  }, [project]);
  return project;
}

/** Broken link / unlinked project. */
export function InvalidRoute({ title }: { title: string }) {
  const { t } = useTranslation('chat');
  const router = useRouter();
  return (
    <View style={{ flex: 1 }}>
      <DetailHeader title={title} />
      <EmptyState
        icon="alert"
        title={t('thread.invalidTitle')}
        body={t('thread.invalidBody')}
        action={{ label: t('channel.toProjects'), onPress: () => router.replace(routes.projects()) }}
        style={{ flex: 1, justifyContent: 'center' }}
      />
    </View>
  );
}
