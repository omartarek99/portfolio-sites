import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const TONE_ICON: Record<Tone, IconName> = { neutral: 'clock', info: 'info', success: 'check-circle', warning: 'alert', danger: 'flag' };

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    chip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised },
    label: { flexShrink: 1 },
    badge: { alignItems: 'center', justifyContent: 'center', minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10 },
    dot: { width: 10, height: 10, borderRadius: 5 },
    avatar: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised },
  });

export interface StatusChipProps {
  label: string;
  tone?: Tone;
  /** overrides the tone's default icon */
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
}

/** Status = icon + text (+ tint). Never colour alone. Text stays `fg` so contrast holds on both themes; the tint lives in the border, wash and icon. */
export function StatusChip({ label, tone = 'neutral', icon, style }: StatusChipProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const hex = { neutral: null, info: c.accent, success: c.success, warning: c.warning, danger: c.danger }[tone];
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[s.chip, hex ? { backgroundColor: `${hex}22`, borderColor: `${hex}66` } : null, style]}
    >
      <Icon name={icon ?? TONE_ICON[tone]} size={14} color={hex ?? c.muted} />
      <Text variant="xs" style={s.label}>
        {label}
      </Text>
    </View>
  );
}

export interface BadgeProps {
  /** omit with `dot` for a bare unread dot */
  count?: number;
  dot?: boolean;
  max?: number;
  tone?: 'highlight' | 'danger';
  style?: StyleProp<ViewStyle>;
}

/** Unread counter/dot. `highlight` = the site's per-theme accent (yellow on dark, blue on light). Renders nothing for 0. */
export function Badge({ count = 0, dot, max = 99, tone = 'highlight', style }: BadgeProps) {
  const s = useStyles(makeStyles);
  const { c, name, f } = useTheme();
  const { t } = useTranslation();
  const fmt = useFmt();
  if (!dot && count <= 0) return null;
  const bg = tone === 'danger' ? c.danger : c.highlight;
  const ink = tone === 'danger' ? '#fff' : name === 'dark' ? c.bg : c.onAccent;
  if (dot) return <View accessible accessibilityLabel={t('a11y.unread', { count: count || 1 })} style={[s.dot, { backgroundColor: bg }, style]} />;
  return (
    <View accessible accessibilityLabel={t('a11y.unread', { count })} style={[s.badge, { backgroundColor: bg }, style]}>
      <Text variant="xs" color={ink} style={{ fontFamily: f.semibold, lineHeight: 14 }} maxFontSizeMultiplier={1.2}>
        {fmt.num(Math.min(count, max)) + (count > max ? '+' : '')}
      </Text>
    </View>
  );
}

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? '')
    .join('')
    .toUpperCase();

/** Initials in a circle (people in chat/activity). Decorative: the name is always rendered next to it. */
export function Avatar({ name, size = 40, style }: { name: string; size?: number; style?: StyleProp<ViewStyle> }) {
  const s = useStyles(makeStyles);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }, style]}
    >
      <Text variant="label" maxFontSizeMultiplier={1.2} style={{ fontSize: Math.round(size * 0.36), lineHeight: Math.round(size * 0.5) }}>
        {initials(name) || '·'}
      </Text>
    </View>
  );
}
