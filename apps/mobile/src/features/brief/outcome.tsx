/** What the user sees once "Send" is tapped: sending, saved-for-later, failed, and the success screen. */
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from 'react-native';
import { briefMessage, type BriefLabels, type ErrorCode } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { openWhatsApp } from '@/lib/links';
import { ensurePushPermission } from '@/lib/push';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Card, Icon, ProgressBar, Reveal, Screen, StatusChip, Text, toast, type IconName } from '@/ui';
import { useBriefSubs, type Sent } from './submit';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    page: { gap: 20, alignItems: 'stretch' },
    hero: { alignItems: 'center', gap: 12 },
    well: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border },
    center: { textAlign: 'center' },
    code: { alignItems: 'center', gap: 8 },
    mono: { fontSize: 28, lineHeight: 36, letterSpacing: 3, textAlign: 'center', writingDirection: 'ltr' },
    bullets: { gap: 12 },
    bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    num: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent },
    grow: { flex: 1 },
    actions: { gap: 8 },
    push: { gap: 12 },
    pushHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    note: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  });

function Frame({ icon, tone, title, body, children, footer }: { icon: IconName; tone?: string; title: string; body: string; children?: ReactNode; footer: ReactNode }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  return (
    <Screen edges={['bottom']} footer={footer} contentContainerStyle={s.page}>
      <Reveal style={s.hero}>
        <View style={s.well}>
          <Icon name={icon} size={32} color={tone ?? c.fg} />
        </View>
        <Text variant="h2" style={s.center} accessibilityRole="header">
          {title}
        </Text>
        <Text muted style={s.center}>
          {body}
        </Text>
      </Reveal>
      {children}
    </Screen>
  );
}

/* ───────────── sending ───────────── */

export function SendingView({ progress, withFiles, onClose }: { progress: number; withFiles: boolean; onClose: () => void }) {
  const { t } = useTranslation('brief');
  const { t: tc } = useTranslation('common');
  const fmt = useFmt();
  const { c } = useTheme();
  const pct = Math.round(progress * 100);
  return (
    <Frame icon="upload" title={t('sending.title')} body={t('sending.body')} footer={<Button variant="secondary" fullWidth onPress={onClose}>{tc('actions.close')}</Button>}>
      {withFiles ? <ProgressBar value={pct} label={t('sending.upload', { pct: fmt.pct(pct) })} /> : <ActivityIndicator color={c.accent} accessibilityLabel={tc('state.sending')} />}
    </Frame>
  );
}

/* ───────────── saved offline ───────────── */

export function QueuedView({ onDone, onAnother }: { onDone: () => void; onAnother: () => void }) {
  const { t } = useTranslation('brief');
  const { t: tc } = useTranslation('common');
  const s = useStyles(makeStyles);
  return (
    <Frame
      icon="clock"
      title={t('queued.title')}
      body={t('queued.body')}
      footer={
        <View style={s.actions}>
          <Button fullWidth onPress={onDone}>
            {tc('actions.done')}
          </Button>
          <Button variant="ghost" fullWidth onPress={onAnother}>
            {t('queued.another')}
          </Button>
        </View>
      }
    >
      <StatusChip label={tc('state.pending')} tone="warning" icon="clock" style={{ alignSelf: 'center' }} />
    </Frame>
  );
}

/* ───────────── failed (not retryable) ───────────── */

export function FailedView({ code, onFix, onClose }: { code?: ErrorCode; onFix: () => void; onClose: () => void }) {
  const { t } = useTranslation('brief');
  const { t: tc } = useTranslation('common');
  const { c } = useTheme();
  const s = useStyles(makeStyles);
  return (
    <Frame
      icon="alert"
      tone={c.danger}
      title={t('failed.title')}
      body={code === 'too_large' ? tc('errors.tooLarge') : t('failed.body')} // our own words, never the server's
      footer={
        <View style={s.actions}>
          <Button fullWidth onPress={onFix}>
            {t('failed.retry')}
          </Button>
          <Button variant="ghost" fullWidth onPress={onClose}>
            {tc('actions.close')}
          </Button>
        </View>
      }
    />
  );
}

/* ───────────── success ───────────── */

const copyText = async (text: string) => {
  const { setStringAsync } = await import('expo-clipboard'); // native module: loaded on demand so the screen still imports on web/tests
  await setStringAsync(text);
};

export function SentView({ sent, onDone }: { sent: Sent; onDone: () => void }) {
  const { t } = useTranslation('brief');
  const { t: ts } = useTranslation('site');
  const { t: tc } = useTranslation('common');
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const fmt = useFmt();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  const copy = async () => {
    try {
      await copyText(sent.refCode);
      setCopied(true);
      AccessibilityInfo.announceForAccessibility(tc('actions.copied'));
    } catch {
      toast.show(tc('errors.generic'), { tone: 'error' });
    }
  };

  const whatsapp = async () => {
    const i = sent.input;
    const labels: BriefLabels = {
      intro: t('whatsapp.intro'),
      ref: t('whatsapp.ref'),
      service: ts('form.service'),
      budget: ts('form.budget'),
      deadline: ts('form.deadline'),
      name: ts('form.name'),
      details: ts('form.details'),
      values: { service: ts(`form.services.${i.service}`), budget: ts(`form.budgets.${i.budget}`), deadline: ts(`form.deadlines.${i.deadline}`) },
    };
    if (!(await openWhatsApp(briefMessage(i, sent.refCode, labels)))) toast.show(tc('errors.generic'), { tone: 'error' });
  };

  return (
    <Frame
      icon="check-circle"
      tone={c.success}
      title={t('sent.title')}
      body={t('sent.body')}
      footer={
        <Button fullWidth onPress={onDone}>
          {tc('actions.done')}
        </Button>
      }
    >
      <Reveal index={1}>
        <Card glow large style={s.code}>
          <Text variant="small" muted>
            {t('sent.ref')}
          </Text>
          <Text
            variant="mono"
            selectable
            adjustsFontSizeToFit
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            accessibilityLabel={`${t('sent.ref')}: ${sent.refCode.split('').join(' ')}`} // spelled out for TalkBack
            style={s.mono}
          >
            {sent.refCode}
          </Text>
          <Text variant="small" muted style={s.center}>
            {t('sent.refHint')}
          </Text>
          <Button variant="secondary" icon={copied ? 'check' : 'copy'} accessibilityLabel={t('sent.copyLabel')} onPress={copy}>
            {copied ? tc('actions.copied') : tc('actions.copy')}
          </Button>
        </Card>
      </Reveal>

      <Reveal index={2} style={s.bullets}>
        <Text variant="h3" accessibilityRole="header">
          {t('next.title')}
        </Text>
        {(['1', '2', '3'] as const).map((n) => (
          <View key={n} style={s.bullet}>
            <View style={s.num} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text variant="xs" color={c.onAccent}>
                {fmt.num(Number(n))}
              </Text>
            </View>
            <Text style={s.grow}>{t(`next.${n}`)}</Text>
          </View>
        ))}
      </Reveal>

      <Reveal index={3} style={s.actions}>
        <Button variant="whatsapp" icon="whatsapp" fullWidth onPress={whatsapp}>
          {t('whatsapp.continue')}
        </Button>
        <PushCard />
      </Reveal>
    </Frame>
  );
}

/** Pre-permission card: we explain first and only ask (once, ever) when the user taps. No auto-prompt, no nagging. */
function PushCard() {
  const { t } = useTranslation('brief');
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const asked = useBriefSubs((x) => x.pushAsked);
  const [result, setResult] = useState<'granted' | 'denied' | 'unavailable' | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = async () => {
    if (busy) return;
    setBusy(true);
    let r: 'granted' | 'denied' | 'unavailable';
    try {
      r = await ensurePushPermission();
    } catch {
      r = 'unavailable';
    }
    useBriefSubs.setState({ pushAsked: true });
    setResult(r);
    setBusy(false);
  };

  if (result)
    return (
      <View style={s.note} accessibilityLiveRegion="polite">
        <Icon name={result === 'granted' ? 'check-circle' : 'info'} size={18} color={result === 'granted' ? c.success : c.muted} />
        <Text variant="small" muted style={s.grow}>
          {t(`push.${result}`)}
        </Text>
      </View>
    );
  if (asked) return null;
  return (
    <Card style={s.push}>
      <View style={s.pushHead}>
        <Icon name="bell" size={22} />
        <Text variant="label" style={s.grow}>
          {t('push.title')}
        </Text>
      </View>
      <Text variant="small" muted>
        {t('push.body')}
      </Text>
      <Button variant="secondary" icon="bell" loading={busy} fullWidth onPress={ask}>
        {t('push.enable')}
      </Button>
      <Button variant="ghost" fullWidth onPress={() => useBriefSubs.setState({ pushAsked: true })}>
        {t('push.later')}
      </Button>
    </Card>
  );
}
