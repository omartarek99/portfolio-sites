import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { DEMO_CODE, isProjectCode, normalizeCode } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { isDemo } from '@/lib/api';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, Field, GradientTitle, Icon, Reveal, Screen, Text, toast, type IconName } from '@/ui';
import { useLinkProject, type LinkError } from './link';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 24 },
    head: { gap: 12 },
    form: { gap: 12 },
    actions: { gap: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    grow: { flex: 1 },
    how: { gap: 12 },
    demo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderColor: c.warning },
    briefHint: { textAlign: 'center' },
  });

const HOW: { icon: IconName; key: 'track' | 'approve' | 'chat' | 'notify' }[] = [
  { icon: 'board', key: 'track' },
  { icon: 'check-circle', key: 'approve' },
  { icon: 'message', key: 'chat' },
  { icon: 'bell', key: 'notify' },
];

export interface LinkEntryProps {
  /** pre-fill (deep link / re-link) */
  defaultCode?: string;
  /** error from an attempt made before this screen (the `/p/<code>` deep link) */
  initialError?: LinkError | null;
  /** explains why we're asking again (expired access) */
  notice?: string;
  /** inside a sheet: just the field + button, no hero / explainer / brief shortcut */
  compact?: boolean;
  onLinked?: (project: { id: string; title: string }) => void;
}

/**
 * "Enter project code": a 6-character field that uppercases and forgives spaces/dashes, validated with the shared
 * `isProjectCode` — the button stays disabled until the code can possibly be right. Shared by the Projects tab,
 * the "add another project" sheet and the deep-link failure state.
 */
export function LinkEntry({ defaultCode = '', initialError = null, notice, compact, onLinked }: LinkEntryProps) {
  const { t } = useTranslation('projects');
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const router = useRouter();
  const { link, pending, error, clearError } = useLinkProject();
  const [value, setValue] = useState(() => normalizeCode(defaultCode).slice(0, 6));
  const [carried, setCarried] = useState(initialError);

  const valid = isProjectCode(value);
  // 6 characters that can never be a code (0/O/1/I) are called out at once; shorter input is not nagged about.
  const shown = error ?? carried ?? (value.length === 6 && !valid ? 'invalid' : null);

  const edit = (text: string) => {
    setValue(normalizeCode(text).slice(0, 6));
    setCarried(null);
    clearError();
  };

  const submit = async () => {
    if (!valid || pending) return;
    setCarried(null);
    const r = await link(value);
    if (!r.ok) return;
    toast.show(t('link.linked', { project: r.title }), { tone: 'success' });
    onLinked?.(r);
  };

  const form: ReactNode = (
    <View style={s.form}>
      {notice ? (
        <Card style={s.notice} accessibilityLabel={notice}>
          <Icon name="alert" size={22} color={c.warning} />
          <Text variant="small" style={s.grow}>
            {notice}
          </Text>
        </Card>
      ) : null}
      <Field
        label={t('entry.label')}
        value={value}
        onChangeText={edit}
        onSubmitEditing={() => void submit()}
        placeholder={t('entry.placeholder')}
        hint={t('entry.hint')}
        error={shown ? t(`link.errors.${shown}`) : undefined}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        importantForAutofill="no"
        returnKeyType="go"
        autoFocus={compact}
        editable={!pending}
      />
      <View style={s.actions}>
        <Button fullWidth icon="link" disabled={!valid} loading={pending} onPress={() => void submit()}>
          {t('entry.submit')}
        </Button>
        {compact ? null : (
          <Button fullWidth variant="secondary" icon="edit" onPress={() => router.navigate(routes.projects())}>
            {t('entry.brief')}
          </Button>
        )}
      </View>
      {isDemo ? (
        <View style={s.demo}>
          <Text variant="small" muted style={s.grow}>
            {t('entry.demo', { code: DEMO_CODE })}
          </Text>
          <Button variant="ghost" onPress={() => edit(DEMO_CODE)}>
            {t('entry.useDemo', { code: DEMO_CODE })}
          </Button>
        </View>
      ) : null}
    </View>
  );

  if (compact) return form;

  return (
    <Screen>
      <View style={s.page}>
        <Reveal>
          <View style={s.head}>
            <GradientTitle variant="title">{t('entry.title')}</GradientTitle>
            <Text variant="body" muted>
              {t('entry.body')}
            </Text>
          </View>
        </Reveal>
        <Reveal index={1}>{form}</Reveal>
        <Reveal index={2}>
          <Text variant="small" muted style={s.briefHint}>
            {t('entry.briefHint')}
          </Text>
        </Reveal>
        <Reveal index={3}>
          <Card style={s.how}>
            <Text variant="label" accessibilityRole="header">
              {t('entry.how.title')}
            </Text>
            {HOW.map(({ icon, key }) => (
              <View key={key} style={s.row}>
                <Icon name={icon} size={22} color={c.accent} />
                <Text variant="small" style={s.grow}>
                  {t(`entry.how.${key}`)}
                </Text>
              </View>
            ))}
          </Card>
        </Reveal>
      </View>
    </Screen>
  );
}
