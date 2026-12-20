import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { Stack, useRouter } from 'expo-router';
import { SITE_URL, isRetryable, type Locale } from '@vizo/shared';
import { reloadApp, setLanguage, useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { useApi } from '@/lib/api';
import { openExternal } from '@/lib/links';
import { usePrefs, type Digits, type ThemeMode } from '@/lib/prefs';
import { routes } from '@/lib/routes';
import { session, useActiveProject, useSession, type LinkedProject } from '@/lib/session';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, Divider, Icon, Screen, SectionHeader, SegmentedControl, Sheet, StatusChip, Text, Touchable, toast, type IconName } from '@/ui';
import { NotificationSettings } from './NotificationSettings';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 24 },
    section: { gap: 12 },
    box: { gap: 12 },
    link: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    grow: { flex: 1, gap: 2 },
    project: { gap: 8 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    preview: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 12, borderRadius: 8, backgroundColor: c.surfaceRaised },
    version: { textAlign: 'center', writingDirection: 'ltr' },
  });

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const s = useStyles(makeStyles);
  return (
    <View style={s.section}>
      <SectionHeader level={3} title={title} subtitle={subtitle} />
      <Card style={s.box}>{children}</Card>
    </View>
  );
}

function LinkRow({ icon, label, onPress, external, danger }: { icon: IconName; label: string; onPress: () => void; external?: boolean; danger?: boolean }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('common');
  const ink = danger ? c.danger : c.fg;
  return (
    <Touchable accessibilityRole="link" accessibilityLabel={label} accessibilityHint={external ? t('a11y.opensExternal') : undefined} onPress={onPress} style={s.link}>
      <Icon name={icon} size={22} color={ink} />
      <Text variant="label" color={ink} style={s.grow}>
        {label}
      </Text>
      <Icon name={external ? 'arrow-up-right' : 'chevron-end'} size={18} color={c.muted} />
    </Touchable>
  );
}

export default function SettingsScreen() {
  const { t } = useTranslation('settings');
  const { t: tc } = useTranslation('common');
  const s = useStyles(makeStyles);
  const { c, f, lang } = useTheme();
  const fmt = useFmt();
  const router = useRouter();
  const api = useApi();
  const mode = usePrefs((p) => p.mode);
  const digits = usePrefs((p) => p.digits);
  const projects = useSession((p) => p.projects);
  const active = useActiveProject();
  // The project a confirm sheet is about is captured when it opens, so the sheet's text survives the list changing under it.
  const [unlinking, setUnlinking] = useState<LinkedProject | null>(null);
  const [deleting, setDeleting] = useState<LinkedProject | null>(null);
  const [busy, setBusy] = useState(false);

  const open = async (path: string) => {
    if (!(await openExternal(`${SITE_URL}${path}`))) toast.show(tc('errors.generic'), { tone: 'error' });
  };
  const fail = (e: unknown) => toast.show(tc(isRetryable(e) ? 'errors.network' : 'errors.generic'), { tone: 'error' });
  const confirm = async (run: () => Promise<void>, close: () => void) => {
    if (busy) return;
    setBusy(true);
    try {
      await run();
      close();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: t('title'),
          headerStyle: { backgroundColor: c.bg },
          headerTintColor: c.fg,
          headerTitleStyle: { fontFamily: f.heading },
          headerShadowVisible: false,
        }}
      />
      <Screen edges={['bottom']}>
        <View style={s.page}>
          <Section title={t('language.title')}>
            <SegmentedControl<Locale>
              accessibilityLabel={t('language.title')}
              value={lang}
              onChange={(l) => void setLanguage(l).then((reload) => reload && reloadApp())}
              options={[
                { value: 'en', label: t('language.en') },
                { value: 'ar', label: t('language.ar') },
              ]}
            />
            <Text variant="small" muted>
              {t('language.note')}
            </Text>
          </Section>

          <Section title={t('theme.title')}>
            <SegmentedControl<ThemeMode>
              accessibilityLabel={t('theme.title')}
              value={mode}
              onChange={(m) => usePrefs.getState().set({ mode: m })}
              options={[
                { value: 'system', label: t('theme.system') },
                { value: 'light', label: t('theme.light'), icon: 'sun' },
                { value: 'dark', label: t('theme.dark'), icon: 'moon' },
              ]}
            />
          </Section>

          <Section title={t('digits.title')}>
            <SegmentedControl<Digits>
              accessibilityLabel={t('digits.title')}
              value={digits}
              onChange={(d) => usePrefs.getState().set({ digits: d })}
              options={[
                { value: 'western', label: t('digits.western') },
                { value: 'arabic', label: t('digits.arabic') },
              ]}
            />
            <View style={s.preview} accessibilityLiveRegion="polite">
              <Text variant="small" muted>
                {t('digits.preview')}
              </Text>
              <Text variant="label">{`${fmt.num(1234567)} · ${fmt.pct(75)} · ${fmt.clock(125)}`}</Text>
            </View>
          </Section>

          {/* Both are about projects linked by code; with none there is nothing to set or to list. */}
          {projects.length > 0 ? (
            <>
            <Section title={t('notifications.title')} subtitle={active ? t('notifications.forProject', { project: active.title }) : undefined}>
              {active ? (
                <NotificationSettings key={active.id} projectId={active.id} />
              ) : (
                <>
                  <Text variant="body" muted>
                    {t('notifications.noProject')}
                  </Text>
                  <Button variant="secondary" onPress={() => router.navigate(routes.projects())}>
                    {t('notifications.goToProjects')}
                  </Button>
                </>
              )}
            </Section>

            <Section title={t('projects.title')}>
              {projects.length === 0 ? (
                <Text variant="body" muted>
                  {t('projects.empty')}
                </Text>
              ) : (
                projects.map((p, i) => (
                  <View key={p.id} style={s.project}>
                    {i > 0 ? <Divider /> : null}
                    <Text variant="label">{p.title}</Text>
                    <Text variant="small" muted>
                      {t('projects.code', { code: p.code })}
                    </Text>
                    <View style={s.actions}>
                      {p.id === active?.id ? (
                        <StatusChip tone="info" icon="check" label={t('projects.active')} />
                      ) : (
                        <Button variant="secondary" onPress={() => session.setActive(p.id)}>
                          {t('projects.makeActive')}
                        </Button>
                      )}
                      <Button variant="ghost" icon="trash" onPress={() => setUnlinking(p)}>
                        {t('projects.unlink')}
                      </Button>
                    </View>
                  </View>
                ))
              )}
            </Section>
            </>
          ) : null}

          <Section title={t('account.title')}>
            <LinkRow icon="user" label={t('account.link')} onPress={() => router.push(routes.account())} />
          </Section>

          <Section title={t('privacy.title')}>
            <LinkRow external icon="shield" label={t('privacy.policy')} onPress={() => void open('/legal/privacy')} />
            <LinkRow external icon="file" label={t('privacy.terms')} onPress={() => void open('/legal/terms')} />
            {active ? <LinkRow danger icon="trash" label={t('privacy.delete')} onPress={() => setDeleting(active)} /> : null}
          </Section>

          <Section title={t('about.title')}>
            <LinkRow icon="info" label={t('about.link')} onPress={() => router.push(routes.about())} />
            <Text variant="small" muted style={s.version}>
              {t('about.version', { version: Constants.expoConfig?.version ?? '0.0.0' })}
            </Text>
          </Section>
        </View>
      </Screen>

      <Sheet visible={!!unlinking} onClose={() => setUnlinking(null)} title={t('projects.unlinkTitle')}>
        <Text variant="body" muted>
          {t('projects.unlinkBody', { project: unlinking?.title ?? '' })}
        </Text>
        <View style={s.actions}>
          <Button variant="secondary" onPress={() => setUnlinking(null)}>
            {tc('actions.cancel')}
          </Button>
          <Button variant="danger" icon="trash" loading={busy} onPress={() => unlinking && void confirm(() => session.unlink(unlinking.id), () => setUnlinking(null))}>
            {t('projects.unlink')}
          </Button>
        </View>
      </Sheet>

      <Sheet visible={!!deleting} onClose={() => setDeleting(null)} title={t('privacy.deleteTitle')}>
        <Text variant="body" muted>
          {t('privacy.deleteBody', { project: deleting?.title ?? '' })}
        </Text>
        <View style={s.actions}>
          <Button variant="secondary" onPress={() => setDeleting(null)}>
            {tc('actions.cancel')}
          </Button>
          <Button
            variant="danger"
            icon="trash"
            loading={busy}
            onPress={() =>
              deleting &&
              void confirm(
                async () => {
                  await api.requestDeletion(deleting.id);
                  await session.unlink(deleting.id);
                  toast.show(t('privacy.deleteDone'), { tone: 'success' });
                },
                () => setDeleting(null),
              )
            }
          >
            {t('privacy.deleteConfirm')}
          </Button>
        </View>
      </Sheet>
    </>
  );
}
