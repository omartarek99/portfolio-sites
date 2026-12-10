/** The five steps of the brief form. Each reads/writes the draft store directly; navigation is the screen's job. */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BUDGETS, DEADLINES, LIMITS, SERVICES, type Budget, type Deadline, type Service } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { pickFiles, type PickedFile, type UploadErrorCode } from '@/lib/upload';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, Chip, Divider, Field, Icon, Text, Touchable, toast, type IconName } from '@/ui';
import { useBriefDraft, type Answers } from './draft';

export type Choose = (p: Partial<Answers>) => void;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    stack: { gap: 12 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tile: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 88, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    tileOn: { backgroundColor: c.accent, borderColor: c.accent },
    well: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised },
    wellOn: { backgroundColor: 'rgba(255,255,255,0.18)' },
    grow: { flex: 1, gap: 2 },
    section: { gap: 8 },
    labelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 4 },
    file: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, paddingStart: 12, borderRadius: 8, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
    issue: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
    rowText: { flex: 1, gap: 2 },
  });

const TILE_ICON: Record<Service, IconName> = { website: 'globe', video: 'film', presentation: 'presentation' };

/* ───────────── 1 · service ───────────── */

export function ServiceStep({ onChoose }: { onChoose: Choose }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('brief');
  const { t: ts } = useTranslation('site');
  const value = useBriefDraft((d) => d.service);
  return (
    <View style={s.stack} accessibilityRole="radiogroup">
      {SERVICES.map((id) => {
        const on = value === id;
        const ink = on ? c.onAccent : c.fg;
        const label = ts(`form.services.${id}`);
        return (
          <Touchable
            key={id}
            accessibilityRole="radio"
            accessibilityLabel={`${label}. ${t(`hint.${id}`)}`}
            accessibilityState={{ checked: on }}
            onPress={() => onChoose({ service: id })}
            style={[s.tile, on && s.tileOn]}
          >
            <View style={[s.well, on && s.wellOn]}>
              <Icon name={TILE_ICON[id]} size={26} color={ink} />
            </View>
            <View style={s.grow}>
              <Text variant="h3" color={ink}>
                {label}
              </Text>
              <Text variant="small" color={on ? c.onAccent : c.muted}>
                {t(`hint.${id}`)}
              </Text>
            </View>
            {on ? <Icon name="check-circle" size={22} color={ink} /> : null}
          </Touchable>
        );
      })}
    </View>
  );
}

/* ───────────── 2 · budget, 3 · deadline ───────────── */

function Choices<T extends string>({ items, value, label, onPick }: { items: readonly T[]; value: T | null; label: (x: T) => string; onPick: (x: T) => void }) {
  const s = useStyles(makeStyles);
  return (
    <View style={s.chips} accessibilityRole="radiogroup">
      {items.map((x) => (
        <Chip key={x} label={label(x)} selected={value === x} onPress={() => onPick(x)} />
      ))}
    </View>
  );
}

export function BudgetStep({ onChoose }: { onChoose: Choose }) {
  const { t: ts } = useTranslation('site');
  const value = useBriefDraft((d) => d.budget);
  return <Choices<Budget> items={BUDGETS} value={value} label={(b) => ts(`form.budgets.${b}`)} onPick={(budget) => onChoose({ budget })} />;
}

export function DeadlineStep({ onChoose }: { onChoose: Choose }) {
  const { t: ts } = useTranslation('site');
  const value = useBriefDraft((d) => d.deadline);
  return <Choices<Deadline> items={DEADLINES} value={value} label={(d) => ts(`form.deadlines.${d}`)} onPick={(deadline) => onChoose({ deadline })} />;
}

/* ───────────── 4 · details ───────────── */

const REJECT_KEY = { size: 'errors.tooLarge', type: 'errors.badType', count: 'errors.tooMany' } as const satisfies Record<UploadErrorCode, string>;
const fileIcon = (type: string): IconName => (type.startsWith('image/') ? 'image' : type === 'application/pdf' ? 'pdf' : 'file');

export function DetailsStep() {
  const s = useStyles(makeStyles);
  const { t } = useTranslation('brief');
  const { t: ts } = useTranslation('site');
  const { t: tc } = useTranslation('common');
  const { c } = useTheme();
  const fmt = useFmt();
  const name = useBriefDraft((d) => d.name);
  const details = useBriefDraft((d) => d.details);
  const files = useBriefDraft((d) => d.files);
  const [skipped, setSkipped] = useState<{ name: string; code: UploadErrorCode }[]>([]);
  const [busy, setBusy] = useState(false);
  const full = files.length >= LIMITS.files;

  const pick = async () => {
    if (busy || full) return;
    setBusy(true);
    try {
      // Size / type / count are checked per file the moment it is picked (see lib/upload validatePick).
      const r = await pickFiles({ existing: files.length });
      useBriefDraft.getState().addFiles(r.files);
      setSkipped(r.rejected);
    } catch {
      toast.show(tc('errors.generic'), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.stack}>
      <Field
        label={ts('form.name')}
        optional
        value={name}
        onChangeText={(v) => useBriefDraft.getState().set({ name: v })}
        maxLength={LIMITS.name}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        returnKeyType="next"
      />
      <Field
        label={ts('form.details')}
        optional
        multiline
        value={details}
        onChangeText={(v) => useBriefDraft.getState().set({ details: v })}
        maxLength={LIMITS.details}
        placeholder={ts('form.detailsPlaceholder')}
        hint={t('details.dictation')}
        autoCapitalize="sentences"
      />

      <View style={s.section}>
        <View style={s.labelRow}>
          <Text variant="label">{t('files.title')}</Text>
          <Text variant="small" muted>
            {ts('form.optional')}
          </Text>
        </View>
        <Text variant="small" muted>
          {ts('form.filesHint')}
        </Text>
        {files.map((f) => (
          <FileRow key={f.uri} file={f} />
        ))}
        {skipped.length ? (
          <View accessibilityLiveRegion="polite" style={s.section}>
            {skipped.map((r, i) => (
              <View key={`${r.name}${i}`} style={s.issue}>
                <Icon name="alert" size={16} color={c.danger} />
                <Text variant="small" color={c.danger} style={{ flex: 1 }}>
                  {t('files.skipped', { name: r.name, reason: tc(REJECT_KEY[r.code]) })}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        <Button variant="secondary" icon="paperclip" loading={busy} disabled={full} onPress={pick}>
          {ts('form.addFiles')}
        </Button>
        {full ? (
          <Text variant="small" muted accessibilityLiveRegion="polite">
            {t('files.full', { max: fmt.num(LIMITS.files) })}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function FileRow({ file }: { file: PickedFile }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('brief');
  const fmt = useFmt();
  return (
    <View style={s.file}>
      <Icon name={fileIcon(file.type)} size={20} color={c.muted} />
      <View style={s.grow}>
        <Text variant="small" numberOfLines={1} ellipsizeMode="middle">
          {file.name}
        </Text>
        <Text variant="xs" muted>
          {fmt.bytes(file.size)}
        </Text>
      </View>
      <Touchable accessibilityLabel={t('files.remove', { name: file.name })} onPress={() => useBriefDraft.getState().removeFile(file.uri)} style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="close" size={20} />
      </Touchable>
    </View>
  );
}

/* ───────────── 5 · review ───────────── */

export function ReviewStep({ onEdit }: { onEdit: (step: number) => void }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('brief');
  const { t: ts } = useTranslation('site');
  const fmt = useFmt();
  const d = useBriefDraft();
  const empty = t('review.empty');
  const rows: { step: number; label: string; value: string; lines?: number }[] = [
    { step: 0, label: ts('form.service'), value: d.service ? ts(`form.services.${d.service}`) : empty },
    { step: 1, label: ts('form.budget'), value: d.budget ? ts(`form.budgets.${d.budget}`) : empty },
    { step: 2, label: ts('form.deadline'), value: d.deadline ? ts(`form.deadlines.${d.deadline}`) : empty },
    { step: 3, label: ts('form.name'), value: d.name.trim() || empty },
    { step: 3, label: ts('form.details'), value: d.details.trim() || empty, lines: 4 },
    { step: 3, label: t('files.title'), value: d.files.length ? d.files.map((f) => `${f.name} (${fmt.bytes(f.size)})`).join('\n') : empty, lines: 4 },
  ];
  return (
    <Card padded={false}>
      {rows.map((r, i) => (
        <View key={r.label}>
          {i ? <Divider /> : null}
          <Touchable
            accessibilityLabel={`${r.label}: ${r.value}`}
            accessibilityHint={t('review.edit', { field: r.label })}
            onPress={() => onEdit(r.step)}
            style={s.row}
          >
            <View style={s.rowText}>
              <Text variant="xs" muted>
                {r.label}
              </Text>
              <Text numberOfLines={r.lines ?? 2} color={r.value === empty ? c.muted : undefined}>
                {r.value}
              </Text>
            </View>
            <Icon name="chevron-end" size={18} color={c.muted} />
          </Touchable>
        </View>
      ))}
    </Card>
  );
}
