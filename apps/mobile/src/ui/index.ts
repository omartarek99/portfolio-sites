/**
 * Vizo design system — mirrors the live site (see docs/BUILD_GUIDE.md §1). Import from '@/ui'.
 * Phase-2 agents may ADD new files under src/ui (new names) but must not edit these.
 */
export { Screen, ScreenInsetContext, type ScreenProps } from './Screen';
export { Text, type TextProps, type TextVariant } from './Text';
export { GradientTitle, type GradientTitleProps } from './GradientTitle';
export { Button, type ButtonProps, type ButtonVariant } from './Button';
export { Chip, type ChipProps } from './Chip';
export { Card, type CardProps } from './Card';
export { Field, type FieldProps } from './Field';
export { Icon, type IconName, type IconProps } from './Icon';
export { Logo } from './Logo';
export { AppHeader } from './AppHeader';
export { ThemeSwitch, LangSwitch } from './Switches';
export { WhatsAppFab } from './WhatsAppFab';
export { TabBar, TAB_BAR_HEIGHT, type TabBarProps } from './TabBar';
export { Terminal, type TerminalEntry, type TerminalProps } from './Terminal';
export { ProgressRing, ProgressBar, type ProgressRingProps, type ProgressBarProps } from './Progress';
export { SegmentedControl, type SegmentedControlProps, type SegmentedOption } from './SegmentedControl';
export { StatusChip, Badge, Avatar, type StatusChipProps, type BadgeProps, type Tone } from './Status';
export { EmptyState, ErrorState, Skeleton, OfflineBanner, type EmptyStateProps, type ErrorStateProps, type SkeletonProps } from './States';
export { Sheet, type SheetProps } from './Sheet';
export { Reveal, type RevealProps } from './Reveal';
export { Touchable, type TouchableProps } from './Touchable';
export { Divider, SectionHeader, type SectionHeaderProps } from './Layout';
export { toast, useToast, ToastHost, type ToastTone } from './Toast';
export { useReducedMotion } from './motion';
