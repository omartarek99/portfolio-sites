/**
 * The brief form (plan §4.2): 5 steps — Service · Budget · Deadline · Details (optional) · Review → Send.
 * Steps 1-3 auto-advance ~150 ms after a choice (Back/Next always work). The draft is persisted after every change
 * and restored next time; sending goes through the outbox (see submit.ts), so offline just means "saved, will send".
 */
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useFmt } from '@/i18n/format';
import { haptics } from '@/lib/haptics';
import { outbox } from '@/lib/outbox';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, Icon, ProgressBar, Reveal, Screen, Sheet, Text, Touchable, toast } from '@/ui';
import { LAST, STEP_COUNT, canNext, isDirty, parseService, useBriefDraft, type Answers } from './draft';
import { FailedView, QueuedView, SendingView, SentView } from './outcome';
import { BudgetStep, DeadlineStep, DetailsStep, ReviewStep, ServiceStep } from './steps';
import { sendBrief, useSendStatus, watchBriefs } from './submit';

const ADVANCE_MS = 150;
const STEP_KEYS = ['service', 'budget', 'deadline', 'details', 'review'] as const;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    root: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingStart: space.gutter, paddingEnd: 4, paddingBottom: 4 },
    grow: { flex: 1 },
    progress: { gap: 6, paddingHorizontal: space.gutter, paddingBottom: 4 },
    head: { gap: 4, marginBottom: space.lg },
    body: { gap: space.md },
    banner: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: space.md },
    footer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    sheet: { gap: 8 },
  });

/** TalkBack/screen-reader users get no auto-advance: a surprise screen change right after a tap is disorienting. */
function useScreenReader() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled().then((v) => live && setOn(v), () => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return on;
}

export default function BriefScreen() {
  const { t } = useTranslation('brief');
  const { t: ts } = useTranslation('site');
  const { t: tc } = useTranslation('common');
  const s = useStyles(makeStyles);
  const { c, lang } = useTheme();
  const fmt = useFmt();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const { service: param } = useLocalSearchParams<{ service?: string }>();

  const ready = useBriefDraft((d) => d.hydrated);
  const step = useBriefDraft((d) => d.step);
  const dirty = useBriefDraft(isDirty);
  const nextOk = useBriefDraft(canNext);
  const fileCount = useBriefDraft((d) => d.files.length);

  const [inited, setInited] = useState(false); // draft read + route param applied (no one-frame flash of the wrong view)
  const [sendId, setSendId] = useState<string | null>(null); // the send this screen is showing
  const [restored, setRestored] = useState(false);
  const [returnTo, setReturnTo] = useState<number | null>(null); // jumped here from Review → go straight back
  const [leaving, setLeaving] = useState(false);
  const { status, sent, failed, progress } = useSendStatus(sendId);
  const reader = useScreenReader();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const inForm = status === 'idle';

  const close = () => (router.canGoBack() ? router.back() : router.replace(routes.home()));
  const go = (n: number) => useBriefDraft.getState().go(n);

  // Once the draft is read from disk: validate the route param, pick up a pending send, drop attachments that vanished.
  useEffect(() => {
    if (!ready) return;
    const svc = parseService(param);
    if (svc && useBriefDraft.getState().jobId) useBriefDraft.getState().reset(); // a new brief from a service page; the send in flight carries on in the outbox
    const d = useBriefDraft.getState();
    setRestored(isDirty(d));
    setSendId(d.jobId);
    if (svc) d.set({ service: svc });
    if (d.pruneMissing()) toast.show(t('files.missing'));
    setInited(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per mount, when hydration finishes
  }, [ready]);

  useEffect(() => watchBriefs(), []);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (status === 'sent') haptics.success();
  }, [status]);

  // Step changes are announced (the progress bar alone doesn't move TalkBack's attention).
  const label = tc('a11y.stepOf', { n: fmt.num(step + 1), total: fmt.num(STEP_COUNT), name: t(`steps.${STEP_KEYS[step] ?? 'service'}`), state: tc('step.current') });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else if (inForm) AccessibilityInfo.announceForAccessibility(label);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the step changes
  }, [step]);

  const back = () => {
    clearTimeout(timer.current);
    setReturnTo(null);
    go(step - 1);
  };
  const next = () => {
    clearTimeout(timer.current);
    const d = useBriefDraft.getState();
    if (!canNext(d)) return;
    setReturnTo(null);
    go(returnTo !== null && d.step < LAST ? returnTo : d.step + 1);
  };
  const requestClose = () => (inForm && dirty ? setLeaving(true) : close());

  // Hardware back: previous step → ask about a dirty draft → leave.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!inForm) return false;
      if (step > 0) {
        back();
        return true;
      }
      if (dirty) {
        setLeaving(true);
        return true;
      }
      return false;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `back` only reads `step`/`setReturnTo`
  }, [inForm, step, dirty]);

  const choose = (p: Partial<Answers>) => {
    const from = useBriefDraft.getState().step;
    useBriefDraft.getState().set(p);
    clearTimeout(timer.current);
    if (reader) return;
    timer.current = setTimeout(() => useBriefDraft.getState().step === from && next(), ADVANCE_MS);
  };

  const send = () => {
    const r = sendBrief(useBriefDraft.getState(), lang);
    if (r.ok) return setSendId(r.id);
    go(r.step);
    toast.show(t('errors.invalid'), { tone: 'error' });
  };

  const jump = (n: number) => {
    setReturnTo(LAST);
    go(n);
  };

  const startOver = () => {
    clearTimeout(timer.current);
    useBriefDraft.getState().reset();
    setRestored(false);
    setReturnTo(null);
  };

  /* ───────── outcome screens ───────── */
  let body = null;
  if (status === 'sent' && sent) body = <SentView sent={sent} onDone={close} />;
  else if (status === 'queued') body = <QueuedView onDone={close} onAnother={() => { startOver(); setSendId(null); }} />;
  else if (status === 'sending') body = <SendingView progress={progress} withFiles={fileCount > 0} onClose={close} />;
  else if (status === 'failed')
    body = (
      <FailedView
        code={failed?.code}
        onClose={close}
        onFix={() => {
          // The failed attempt's key is spent: the corrected brief gets a fresh one. The draft itself was never touched.
          if (failed) outbox.dismissFailed(failed.id);
          useBriefDraft.setState({ jobId: null, step: LAST });
          setSendId(null);
        }}
      />
    );

  const heading = step === LAST ? t('review.title') : ts(`form.${(['service', 'budget', 'deadline', 'details'] as const)[step] ?? 'service'}`);
  const last = step === LAST;

  return (
    <KeyboardAvoidingView behavior="padding" style={s.root}>
      <View style={[s.header, { paddingTop: top + 8 }]}>
        <Text variant="h3" accessibilityRole="header" style={s.grow}>
          {ts('form.title')}
        </Text>
        <Touchable accessibilityLabel={tc('a11y.close')} onPress={requestClose} style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={24} />
        </Touchable>
      </View>

      {!ready || !inited ? null : body ?? (
        <>
          <View style={s.progress}>
            <ProgressBar value={((step + 1) / STEP_COUNT) * 100} height={6} label={label} />
            <Text variant="xs" muted accessibilityElementsHidden importantForAccessibility="no">
              {t('progress', { n: fmt.num(step + 1), total: fmt.num(STEP_COUNT) })}
            </Text>
          </View>
          <Screen
            edges={['bottom']}
            footer={
              <View style={s.footer}>
                {step > 0 ? (
                  <Button variant="secondary" icon="chevron-start" onPress={back}>
                    {tc('actions.back')}
                  </Button>
                ) : null}
                <Button
                  fullWidth
                  style={s.grow}
                  icon={last ? 'send' : undefined}
                  disabled={!last && !nextOk}
                  accessibilityHint={!last && !nextOk ? t('nav.choose') : undefined}
                  onPress={last ? send : next}
                >
                  {last ? t('nav.send') : step === 3 ? t('nav.review') : tc('actions.next')}
                </Button>
              </View>
            }
          >
            <Reveal key={step} style={s.body}>
              {restored ? (
                <View style={s.banner}>
                  <Text variant="small" muted>
                    {t('draft.restored')}
                  </Text>
                  <Button variant="ghost" icon="refresh" onPress={startOver}>
                    {t('draft.startOver')}
                  </Button>
                </View>
              ) : null}
              <View style={s.head}>
                <Text variant="h2" accessibilityRole="header">
                  {heading}
                </Text>
                <Text muted>{t(`sub.${STEP_KEYS[step] ?? 'service'}`)}</Text>
              </View>
              {step === 0 ? <ServiceStep onChoose={choose} /> : null}
              {step === 1 ? <BudgetStep onChoose={choose} /> : null}
              {step === 2 ? <DeadlineStep onChoose={choose} /> : null}
              {step === 3 ? <DetailsStep /> : null}
              {step === LAST ? <ReviewStep onEdit={jump} /> : null}
            </Reveal>
          </Screen>
        </>
      )}

      <Sheet visible={leaving} onClose={() => setLeaving(false)} title={t('leave.title')}>
        <View style={s.sheet}>
          <Text muted>{t('leave.body')}</Text>
          <Button
            fullWidth
            onPress={() => {
              setLeaving(false);
              close();
            }}
          >
            {t('leave.keep')}
          </Button>
          <Button
            variant="danger"
            fullWidth
            onPress={() => {
              setLeaving(false);
              startOver();
              close();
            }}
          >
            {t('leave.discard')}
          </Button>
          <Button variant="ghost" fullWidth onPress={() => setLeaving(false)}>
            {t('leave.stay')}
          </Button>
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}
