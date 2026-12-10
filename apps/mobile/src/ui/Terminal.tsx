import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { fonts, radii } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useStyles, useTheme, type Theme } from '@/theme';
import { useReducedMotion } from './motion';
import { Text } from './Text';

export interface TerminalEntry {
  cmd: string;
  out: string;
}

export interface TerminalProps {
  /** history, oldest first (the newest 12 are shown) */
  entries: readonly TerminalEntry[];
  /** called with the trimmed command; the owner decides what it means */
  onSubmit?: (cmd: string) => void;
  /** default to site:terminal.* */
  title?: string;
  prompt?: string;
  hint?: string;
  inputLabel?: string;
  /** reveal each new output progressively (off under reduce-motion) */
  typewriter?: boolean;
  style?: StyleProp<ViewStyle>;
}

const SHOWN = 12;
const MAX_CMD = 64;

const makeStyles = ({ c }: Theme) => {
  const k = c.terminal;
  // The terminal is code: always LTR and left-aligned, even in Arabic (same as the site).
  const mono = { fontFamily: fonts.mono, fontSize: 14, lineHeight: 22, textAlign: 'left', writingDirection: 'ltr' } as const;
  return StyleSheet.create({
    card: { direction: 'ltr', backgroundColor: k.bg, borderRadius: radii.terminal, borderWidth: 1, borderColor: k.border, overflow: 'hidden' },
    head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: k.border },
    dots: { flexDirection: 'row', gap: 6 },
    dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: k.muted },
    title: { flex: 1, color: k.muted, textAlign: 'left', writingDirection: 'ltr' },
    body: { padding: 16, gap: 4 },
    line: { ...mono, color: k.muted },
    cmd: { color: k.text, fontWeight: '700' },
    row: { flexDirection: 'row', alignItems: 'center' },
    input: { ...mono, flex: 1, minHeight: 44, paddingVertical: 0, color: k.text },
    hint: { color: k.muted, textAlign: 'left', writingDirection: 'ltr', marginTop: 8 },
  });
};

/** Presentational "meet Vizo" card — inverted colours, mono body, always LTR. The Home screen supplies entries + onSubmit. */
export function Terminal({ entries, onSubmit, title, prompt, hint, inputLabel, typewriter, style }: TerminalProps) {
  const { t } = useTranslation('site');
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const reduce = useReducedMotion();
  const [value, setValue] = useState('');
  const [typed, setTyped] = useState<number | null>(null); // chars of the newest output shown so far; null = all
  const shown = entries.slice(-SHOWN);
  const count = entries.length;
  const seen = useRef(count);
  const ps = prompt ?? t('terminal.prompt');

  useEffect(() => {
    if (count <= seen.current) {
      seen.current = count;
      return;
    }
    seen.current = count;
    const out = entries[count - 1]?.out ?? '';
    if (!typewriter || reduce || !out) return;
    const step = Math.max(1, Math.ceil(out.length / 40)); // ≈0.6 s however long the reply
    let n = 0;
    setTyped(0);
    const id = setInterval(() => {
      n += step;
      if (n >= out.length) {
        clearInterval(id);
        setTyped(null);
      } else setTyped(n);
    }, 16);
    return () => {
      clearInterval(id);
      setTyped(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when a new entry arrives
  }, [count, typewriter, reduce]);

  const submit = () => {
    const cmd = value.trim().slice(0, MAX_CMD);
    if (!cmd) return;
    setValue('');
    onSubmit?.(cmd);
  };

  return (
    <View style={[s.card, style]}>
      <View style={s.head}>
        <View style={s.dots} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {[0.6, 0.4, 0.25].map((o) => (
            <View key={o} style={[s.dot, { opacity: o }]} />
          ))}
        </View>
        <Text variant="xs" numberOfLines={1} ellipsizeMode="tail" style={s.title}>
          {title ?? t('terminal.title')}
        </Text>
      </View>
      <View style={s.body}>
        <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
          {shown.map((e, i) => {
            const last = i === shown.length - 1 && typed !== null;
            return (
              <View key={count - shown.length + i}>
                <Text variant="mono" style={s.line}>
                  {ps} <Text variant="mono" style={[s.line, s.cmd]}>{e.cmd}</Text>
                </Text>
                <Text variant="mono" style={s.line}>{last ? e.out.slice(0, typed) : e.out}</Text>
              </View>
            );
          })}
        </View>
        <View style={s.row}>
          <Text variant="mono" style={s.line}>{ps} </Text>
          <TextInput
            value={value}
            onChangeText={setValue}
            onSubmitEditing={submit}
            submitBehavior="submit"
            returnKeyType="send"
            maxLength={MAX_CMD}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            accessibilityLabel={inputLabel ?? t('terminal.inputLabel')}
            selectionColor={c.terminal.text}
            style={s.input}
          />
        </View>
        <Text variant="xs" style={s.hint}>
          {hint ?? t('terminal.hint')}
        </Text>
      </View>
    </View>
  );
}

