/** The scrolling content of the task sheet: facts, blocked reason, description, checklist, attachments, thread preview, history. */
import { memo, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { TASK_STATUSES, milestoneLabelKey, space, type Activity, type ChecklistItem, type FileRef, type ProjectKind, type Task, type TaskStatus } from '@vizo/shared';
import { useFmt } from '@/i18n/format';
import { useTranslation } from '@/i18n';
import { useActivity, useFiles, useMessages } from '@/lib/queries';
import { routes } from '@/lib/routes';
import { useStyles, useTheme, type Theme } from '@/theme';
import { Avatar, Button, Divider, Icon, Skeleton, StatusChip, Text, Touchable, type IconName } from '@/ui';
import { BlockedFlag, ChecklistBar, DueLabel, LabelTags, PriorityLabel, StatusPill } from './TaskParts';
import { REQUEST_LOOK } from './TaskCard';
import { ltr, tickLock } from './taskLogic';

const makeStyles = ({ c }: Theme) =>
  StyleSheet.create({
    section: { gap: space.md },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
    fact: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 32 },
    factLabel: { width: 104 },
    factValue: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    check: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs },
    box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: c.borderStrong, alignItems: 'center', justifyContent: 'center' },
    boxOn: { backgroundColor: c.accent, borderColor: c.accent },
    boxOff: { opacity: 0.55 },
    grow: { flex: 1 },
    struck: { textDecorationLine: 'line-through' },
    file: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    msg: { flexDirection: 'row', gap: space.md },
    msgBody: { flex: 1, gap: 2 },
    msgHead: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, flexWrap: 'wrap' },
    event: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.borderStrong, marginTop: 8 },
  });

const Section = ({ title, children }: { title: string; children: ReactNode }) => {
  const s = useStyles(makeStyles);
  return (
    <View style={s.section}>
      <Text variant="label" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
};

const Fact = ({ label, children }: { label: string; children: ReactNode }) => {
  const s = useStyles(makeStyles);
  return (
    <View style={s.fact}>
      <Text variant="small" muted style={s.factLabel}>
        {label}
      </Text>
      <View style={s.factValue}>{children}</View>
    </View>
  );
};

/* ───────── checklist: the client may tick ONLY their own items ───────── */

const ChecklistRow = memo(function ChecklistRow({ task, item, pending, onToggle }: { task: Task; item: ChecklistItem; pending: boolean; onToggle: (task: Task, item: ChecklistItem) => void }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('tasks');
  const lock = tickLock(task, item);
  const why = lock === 'omar' ? t('checklist.omar') : lock === 'done' ? t('checklist.doneTask') : undefined;
  return (
    <Touchable
      accessibilityRole="checkbox"
      accessibilityLabel={item.text}
      accessibilityHint={why ? `${why}. ${t('checklist.locked')}` : undefined}
      accessibilityState={{ checked: item.done, disabled: !!lock || pending, busy: pending }}
      onPress={() => onToggle(task, item)}
      style={s.check}
    >
      <View style={[s.box, item.done && s.boxOn, lock && s.boxOff]}>{item.done ? <Icon name="check" size={16} color={c.onAccent} strokeWidth={2.5} /> : null}</View>
      <View style={s.grow}>
        <Text variant="body" muted={item.done} style={item.done ? s.struck : undefined}>
          {item.text}
        </Text>
        {why ? (
          <Text variant="xs" muted>
            {why}
          </Text>
        ) : null}
      </View>
    </Touchable>
  );
});

/* ───────── attachments ───────── */

const fileIcon = (type: string): IconName => (type.startsWith('image/') ? 'image' : type === 'application/pdf' ? 'pdf' : 'file');

function FileRow({ file, fileId, projectId, note }: { file: FileRef; fileId?: string; projectId: string; note?: string }) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const fmt = useFmt();
  const router = useRouter();
  const body = (
    <>
      <Icon name={fileIcon(file.type)} size={22} color={c.muted} />
      <View style={s.grow}>
        <Text variant="small" numberOfLines={1} style={{ writingDirection: 'ltr', textAlign: 'auto' }}>
          {file.name}
        </Text>
        <Text variant="xs" muted>
          {note ? `${fmt.bytes(file.size)} · ${note}` : fmt.bytes(file.size)}
        </Text>
      </View>
      {fileId ? <Icon name="chevron-end" size={18} color={c.muted} /> : null}
    </>
  );
  return fileId ? (
    <Touchable onPress={() => router.push(routes.file(projectId, fileId))} accessibilityLabel={file.name} style={s.file}>
      {body}
    </Touchable>
  ) : (
    <View style={s.file}>{body}</View>
  );
}

/* ───────── history: "Omar moved VZ-12 to Client review · 2h" ───────── */

const isStatus = (v: string | undefined): v is TaskStatus => TASK_STATUSES.includes(v as TaskStatus);

function useHistoryText() {
  const { t } = useTranslation('tasks');
  const fmt = useFmt();
  return (a: Activity) => {
    const who = t(`who.${a.actor}`);
    const key = ltr(a.meta.taskKey ?? '');
    const text =
      a.type === 'task_moved' && isStatus(a.meta.to)
        ? t('history.moved', { who, key, status: t(`status.${a.meta.to}`) })
        : a.type === 'task_completed'
          ? t('history.completed', { who, key })
          : a.type === 'comment_added'
            ? t('history.commented', { who, key })
            : a.type === 'request_created'
              ? t('history.requested', { who, key })
              : a.type === 'request_triaged' && a.meta.state === 'declined'
                ? t('history.declined', { who, key })
                : a.type === 'request_triaged' && a.meta.state === 'accepted'
                  ? t('history.accepted', { who, key })
                  : t('history.updated', { who, key });
    return t('history.line', { text, when: fmt.ago(a.createdAt) });
  };
}

/** A client request in the detail sheet: where it stands instead of a workflow status. */
function RequestStatus({ task }: { task: Task }) {
  const s = useStyles(makeStyles);
  const { t } = useTranslation('tasks');
  const st = task.requestState ?? 'pending';
  const help = st === 'declined' ? (task.declineReason ? t('request.reason', { reason: task.declineReason }) : undefined) : t(`request.help.${st}`);
  return (
    <View style={s.section}>
      <StatusChip label={t(`request.state.${st}`)} {...REQUEST_LOOK[st]} />
      {help ? (
        <Text variant="small" muted>
          {help}
        </Text>
      ) : null}
    </View>
  );
}

/* ───────── body ───────── */

export interface TaskDetailBodyProps {
  task: Task;
  projectId: string;
  kind: ProjectKind;
  ticking: ReadonlySet<string>;
  sent: FileRef[];
  onToggle: (task: Task, item: ChecklistItem) => void;
}

export function TaskDetailBody({ task, projectId, kind, ticking, sent, onToggle }: TaskDetailBodyProps) {
  const s = useStyles(makeStyles);
  const { c } = useTheme();
  const { t } = useTranslation('tasks');
  const fmt = useFmt();
  const router = useRouter();
  const files = useFiles(projectId).data;
  const thread = useMemo(() => ({ kind: 'task' as const, id: task.id }), [task.id]);
  const messagesQ = useMessages(projectId, thread);
  const activityQ = useActivity(projectId);
  const historyText = useHistoryText();

  const recent = useMemo(() => (messagesQ.data?.pages[0] ?? []).slice(0, 3).reverse(), [messagesQ.data]);
  const history = useMemo(() => (activityQ.data?.pages.flat() ?? []).filter((a) => a.refId === task.id).slice(0, 6), [activityQ.data, task.id]);
  // ponytail: FileRef (task attachment) carries no file id, so match the project file by name+size; unmatched ones stay non-tappable.
  const fileId = (f: FileRef) => files?.find((x) => x.name === f.name && x.size === f.size)?.id;

  return (
    <View style={{ gap: space.xl }}>
      <View style={s.section}>
        <Text variant="h3" accessibilityRole="header">
          {task.title}
        </Text>
        {task.isRequest ? (
          <RequestStatus task={task} />
        ) : (
          <View style={s.row}>
            <StatusPill status={task.status} />
            <PriorityLabel priority={task.priority} />
          </View>
        )}
        {task.blockedReason ? <BlockedFlag reason={task.blockedReason} /> : null}
      </View>

      <View>
        {task.milestoneKey ? (
          <Fact label={t('fact.milestone')}>
            <Text variant="small">{t(`milestone.${milestoneLabelKey(kind, task.milestoneKey)}`)}</Text>
          </Fact>
        ) : null}
        <Fact label={t('fact.assignee')}>
          <Icon name="user" size={14} color={task.assignee === 'client' ? c.accent : c.muted} />
          <Text variant="small">{t(`assignee.${task.assignee}`)}</Text>
        </Fact>
        <Fact label={t('fact.due')}>{task.dueDate ? <DueLabel task={task} /> : <Text variant="small" muted>{t('due.none')}</Text>}</Fact>
        {task.labels.length ? (
          <Fact label={t('fact.labels')}>
            <LabelTags labels={task.labels} max={task.labels.length} />
          </Fact>
        ) : null}
      </View>

      {task.description ? (
        <Section title={t('section.description')}>
          <Text variant="body">{task.description}</Text>
        </Section>
      ) : null}

      {task.checklist.length ? (
        <Section title={t('section.checklist')}>
          <ChecklistBar task={task} />
          <View accessibilityRole="list">
            {task.checklist.map((item) => (
              <ChecklistRow key={item.id} task={task} item={item} pending={ticking.has(item.id)} onToggle={onToggle} />
            ))}
          </View>
        </Section>
      ) : null}

      {task.attachments.length || sent.length ? (
        <Section title={t('section.attachments')}>
          {task.attachments.map((f) => (
            <FileRow key={f.key} file={f} fileId={fileId(f)} projectId={projectId} />
          ))}
          {sent.map((f) => (
            <FileRow key={f.key} file={f} projectId={projectId} note={t('attachments.sentByYou')} />
          ))}
        </Section>
      ) : null}

      <Section title={t('section.thread')}>
        {messagesQ.isPending ? (
          <Skeleton height={48} />
        ) : messagesQ.isError && !messagesQ.data ? (
          <Text variant="small" muted>
            {t('thread.error')}
          </Text>
        ) : recent.length ? (
          recent.map((m) => (
            <View key={m.id} style={s.msg}>
              <Avatar name={m.authorName} size={32} />
              <View style={s.msgBody}>
                <View style={s.msgHead}>
                  <Text variant="label">{m.authorName}</Text>
                  <Text variant="xs" muted>
                    {fmt.ago(m.createdAt)}
                  </Text>
                </View>
                <Text variant="small" numberOfLines={3}>
                  {m.body}
                </Text>
                {m.attachments.length ? (
                  <Text variant="xs" muted>
                    {t('thread.attached', { count: m.attachments.length, n: fmt.num(m.attachments.length) })}
                  </Text>
                ) : null}
              </View>
            </View>
          ))
        ) : (
          <Text variant="small" muted>
            {t('thread.empty')}
          </Text>
        )}
        <Button variant="secondary" icon="message" fullWidth onPress={() => router.push(routes.thread(projectId, 'task', task.id))}>
          {t('thread.open')}
        </Button>
      </Section>

      <Section title={t('section.history')}>
        {activityQ.isPending ? (
          <Skeleton height={32} />
        ) : history.length ? (
          history.map((a) => (
            <View key={a.id} style={s.event}>
              <View style={s.dot} />
              <Text variant="small" style={s.grow}>
                {historyText(a)}
              </Text>
            </View>
          ))
        ) : (
          <Text variant="small" muted>
            {t('history.empty')}
          </Text>
        )}
      </Section>
      <Divider />
    </View>
  );
}
