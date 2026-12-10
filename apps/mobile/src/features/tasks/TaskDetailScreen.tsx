/**
 * Task detail — a bottom-sheet-style screen over the board that expands to full screen.
 * Route: /project/[id]/task/[taskId] (root stack). For the sheet look the root layout should present it as
 * `transparentModal` (see requests in the report); on a plain card it still works, over a dimmed background.
 * One big primary action for the current step: Approve / Request changes, or Upload content, or nothing.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { canClientReview, motion, radii, space, type ProjectKind, type Task } from '@vizo/shared';
import { useTranslation } from '@/i18n';
import { useOverview, useTasks } from '@/lib/queries';
import { routes } from '@/lib/routes';
import { useSession } from '@/lib/session';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Button, EmptyState, ErrorState, Icon, OfflineBanner, Skeleton, Text, Touchable, useReducedMotion } from '@/ui';
import { ApproveSheet, ChangesSheet } from './ReviewSheets';
import { TaskDetailBody } from './TaskDetailBody';
import { ltr } from './taskLogic';
import { useTaskActions } from './useTaskActions';

const COLLAPSED = 0.78; // share of the window height
const DRAG = 48;

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: c.overlay },
    sheet: { backgroundColor: c.bg, borderWidth: 1, borderBottomWidth: 0, borderColor: c.border, overflow: 'hidden' },
    grab: { alignItems: 'center', paddingTop: 10, paddingBottom: 2 },
    bar: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.borderStrong },
    head: { flexDirection: 'row', alignItems: 'center', paddingStart: space.gutter, paddingEnd: space.sm },
    key: { flex: 1 },
    icon: { alignItems: 'center', justifyContent: 'center' },
    body: { paddingHorizontal: space.gutter, paddingTop: space.sm, paddingBottom: space.xl },
    footer: { gap: space.sm, paddingHorizontal: space.gutter, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, backgroundColor: c.bg },
    big: { minHeight: 56 },
    center: { padding: space.gutter, gap: space.md },
  });

/** Dimmed scrim + sheet. Drag the handle up to expand, down to collapse/close; the chevron does the same for a11y. */
function Frame({ title, footer, onClose, children }: { title: string; footer?: ReactNode; onClose: () => void; children: ReactNode }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation(['tasks', 'common']);
  const reduce = useReducedMotion();
  const { height } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const [full, setFull] = useState(false);
  const collapsed = Math.round(height * COLLAPSED);
  const h = useSharedValue(collapsed);
  const rise = useSharedValue(reduce ? 0 : height);

  useEffect(() => {
    rise.value = reduce ? 0 : withTiming(0, { duration: motion.slow, easing: Easing.out(Easing.cubic) });
  }, [reduce, rise]);
  useEffect(() => {
    const to = full ? height : collapsed;
    h.value = reduce ? to : withTiming(to, { duration: motion.base, easing: Easing.out(Easing.cubic) });
  }, [full, height, collapsed, reduce, h]);

  const live = useRef({ full, onClose });
  live.current = { full, onClose };
  const drag = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderRelease: (_e, g) => {
        if (g.dy < -DRAG) setFull(true);
        else if (g.dy > DRAG) (live.current.full ? setFull(false) : live.current.onClose());
      },
    }),
  ).current;

  const sheet = useAnimatedStyle(() => ({ height: h.value, transform: [{ translateY: rise.value }] }));
  return (
    <View style={s.root}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('common:a11y.close')} onPress={onClose} style={s.scrim} />
      <Animated.View
        accessibilityViewIsModal
        style={[s.sheet, full ? { borderRadius: 0, paddingTop: ins.top } : { borderTopStartRadius: radii.card, borderTopEndRadius: radii.card }, sheet]}
      >
        <View {...drag.panHandlers}>
          <View style={s.grab}>
            <View style={s.bar} />
          </View>
          <View style={s.head}>
            <Text variant="small" muted numberOfLines={1} style={s.key}>
              {title}
            </Text>
            <Touchable onPress={() => setFull((f) => !f)} accessibilityLabel={t(full ? 'tasks:detail.collapse' : 'tasks:detail.expand')} style={s.icon}>
              <Icon name={full ? 'chevron-down' : 'chevron-up'} size={22} color={c.fg} />
            </Touchable>
            <Touchable onPress={onClose} accessibilityLabel={t('common:a11y.close')} style={s.icon}>
              <Icon name="close" size={22} color={c.fg} />
            </Touchable>
          </View>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
          {children}
        </ScrollView>
        {footer ? <View style={[s.footer, { paddingBottom: space.lg + ins.bottom }]}>{footer}</View> : null}
      </Animated.View>
    </View>
  );
}

/** Route ids are untrusted input: bounded, no control characters. */
const validId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64 && !/[\u0000-\u001f]/.test(v);

export default function TaskDetailScreen() {
  const { id, taskId } = useLocalSearchParams<{ id: string; taskId: string }>();
  const project = useSession((st) => st.projects.find((p) => p.id === id));
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace(routes.tasks()));
  const { t } = useTranslation('tasks');
  if (!validId(id) || !validId(taskId) || !project) {
    return (
      <Frame title={t('title')} onClose={close}>
        <EmptyState icon="alert" title={t('detail.notFound.title')} body={t('detail.notFound.body')} />
      </Frame>
    );
  }
  return <Detail projectId={id} taskId={taskId} kind={project.kind} onClose={close} />;
}

function Detail({ projectId, taskId, kind, onClose }: { projectId: string; taskId: string; kind: ProjectKind; onClose: () => void }) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation(['tasks', 'common']);
  const tasksQ = useTasks(projectId);
  const overview = useOverview(projectId).data;
  const actions = useTaskActions(projectId);
  const [step, setStep] = useState<'approve' | 'changes' | null>(null);

  // the overview already knows the tasks waiting on the client, so those open instantly
  const task: Task | undefined = tasksQ.data?.find((x) => x.id === taskId) ?? (tasksQ.data ? undefined : overview?.waitingOnMe.find((x) => x.id === taskId));

  let content: ReactNode;
  let footer: ReactNode = null;
  if (!task && tasksQ.isPending && tasksQ.fetchStatus === 'paused') {
    content = <ErrorState title={t('errors.offline')} onRetry={() => void tasksQ.refetch()} />; // offline with nothing cached
  } else if (!task && tasksQ.isPending) {
    content = (
      <View style={s.center} accessible accessibilityLabel={t('common:state.loading')} accessibilityState={{ busy: true }}>
        <Skeleton height={28} width="70%" />
        <Skeleton height={20} width="40%" />
        <Skeleton height={96} />
      </View>
    );
  } else if (!task && tasksQ.isError) {
    content = <ErrorState title={t('detail.loadError')} onRetry={() => void tasksQ.refetch()} />;
  } else if (!task) {
    content = <EmptyState icon="alert" title={t('detail.notFound.title')} body={t('detail.notFound.body')} action={{ label: t('common:actions.back'), onPress: onClose }} />;
  } else {
    content = <TaskDetailBody task={task} projectId={projectId} kind={kind} ticking={actions.ticking} sent={actions.sent} onToggle={actions.toggle} />;
    const locked = actions.busy !== null;
    if (canClientReview(task)) {
      footer = (
        <>
          <Button icon="check" fullWidth style={s.big} disabled={locked} onPress={() => setStep('approve')}>
            {t('action.approve')}
          </Button>
          <Button variant="secondary" icon="edit" fullWidth disabled={locked} onPress={() => setStep('changes')}>
            {t('action.changes')}
          </Button>
        </>
      );
    } else if (task.assignee === 'client' && task.status !== 'done' && !task.isRequest) {
      footer = (
        <Button icon="upload" fullWidth style={s.big} loading={actions.busy === 'upload'} disabled={locked} onPress={() => void actions.upload(task)}>
          {actions.busy === 'upload' ? t('action.uploading') : t('action.upload')}
        </Button>
      );
    }
  }

  return (
    <>
      <Frame title={task ? ltr(task.key) : t('title')} footer={footer} onClose={onClose}>
        <OfflineBanner />
        {content}
      </Frame>
      {task ? (
        <>
          <ApproveSheet
            visible={step === 'approve'}
            taskKey={task.key}
            busy={actions.busy === 'approve'}
            onClose={() => setStep(null)}
            onConfirm={async () => {
              if (await actions.approve(task)) setStep(null);
            }}
          />
          <ChangesSheet
            key={task.status}
            visible={step === 'changes'}
            busy={actions.busy === 'changes'}
            onClose={() => setStep(null)}
            onSend={async (note) => {
              if (await actions.requestChanges(task, note)) setStep(null);
            }}
          />
        </>
      ) : null}
    </>
  );
}
