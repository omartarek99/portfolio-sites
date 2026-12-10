import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { radii } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';

export interface FieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  /** shows the muted "(optional)" marker next to the label */
  optional?: boolean;
  /** our own i18n string — never raw server text */
  error?: string;
  hint?: string;
  style?: StyleProp<ViewStyle>;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

const makeStyles = ({ c, f }: Theme) =>
  StyleSheet.create({
    wrap: { gap: 6 },
    labelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 4 },
    input: {
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: radii.btn,
      paddingVertical: 10,
      paddingHorizontal: 12,
      minHeight: 48,
      color: c.fg,
      fontFamily: f.text,
      fontSize: 14,
    },
    multi: { minHeight: 112, textAlignVertical: 'top' },
    focus: { borderColor: c.accent },
    bad: { borderColor: c.danger },
    err: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    errText: { flex: 1 },
  });

/** Label above, muted "(optional)", fill `fg@3%` + hairline border, radius 8; error text with icon (never colour alone). */
export function Field({ label, optional, error, hint, style, multiline, onFocus, onBlur, ref, ...p }: FieldProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('site');
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.wrap, style]}>
      <View style={s.labelRow}>
        <Text variant="label">{label}</Text>
        {optional ? (
          <Text variant="small" muted>
            {t('form.optional')}
          </Text>
        ) : null}
      </View>
      <TextInput
        ref={ref}
        placeholderTextColor={c.faint}
        selectionColor={c.accent}
        cursorColor={c.accent}
        {...p}
        multiline={multiline}
        accessibilityLabel={error ? `${label}, ${error}` : label}
        accessibilityHint={hint}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[s.input, multiline && s.multi, focused && s.focus, !!error && s.bad]}
      />
      {error ? (
        <View style={s.err} accessibilityLiveRegion="polite">
          <Icon name="alert" size={16} color={c.danger} />
          <Text variant="small" color={c.danger} style={s.errText}>
            {error}
          </Text>
        </View>
      ) : hint ? (
        <Text variant="small" muted>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
