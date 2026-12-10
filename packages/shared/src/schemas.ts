/**
 * Domain schemas — the single contract shared by the Android app and the API.
 * Validation lives here once; the API parses requests with these, the app builds forms from them.
 */
import { z } from 'zod';

/* ─────────────────────────── primitives ─────────────────────────── */

export const LOCALES = ['en', 'ar'] as const;
export const Locale = z.enum(LOCALES);
export type Locale = z.infer<typeof Locale>;

export const Role = z.enum(['omar', 'client']);
export type Role = z.infer<typeof Role>;
export const Actor = z.enum(['omar', 'client', 'system']);
export type Actor = z.infer<typeof Actor>;

const IsoDate = z.iso.datetime();
const Id = z.string().min(1).max(64);

export const LIMITS = {
  files: 3,
  fileBytes: 10 * 1024 * 1024,
  name: 80,
  details: 2000,
  message: 4000,
  note: 1000,
  title: 120,
} as const;

/** Images, PDF, Word, PowerPoint — same list the website advertises. */
export const ALLOWED_MIME = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
] as const;

/* ─────────────────────────── codes ─────────────────────────── */

/** No 0/O/1/I — codes are read aloud and typed on phones. */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PROJECT_CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
export const REF_CODE_RE = /^VZ-[A-HJ-NP-Z2-9]{6}$/;

/** Uppercase, drop spaces/dashes ("ab 12-cd" → "AB12CD"). Does not validate. */
export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const isProjectCode = (s: string) => PROJECT_CODE_RE.test(normalizeCode(s));

/** `randomInt(n)` must return a uniform integer in [0, n). Server passes crypto.randomInt. */
export const makeCode = (randomInt: (n: number) => number, len = 6) =>
  Array.from({ length: len }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
export const makeRefCode = (randomInt: (n: number) => number) => `VZ-${makeCode(randomInt)}`;

/* ─────────────────────────── files & uploads ─────────────────────────── */

export const FileRef = z.object({
  key: z.string().min(1).max(256),
  name: z.string().min(1).max(200),
  size: z.number().int().positive().max(LIMITS.fileBytes),
  type: z.enum(ALLOWED_MIME),
});
export type FileRef = z.infer<typeof FileRef>;

export const UploadRequest = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(ALLOWED_MIME),
  size: z.number().int().positive().max(LIMITS.fileBytes),
  purpose: z.enum(['brief', 'project']),
});
export type UploadRequest = z.infer<typeof UploadRequest>;

export const UploadTicket = z.object({
  key: z.string(),
  /** presigned PUT url (direct to MinIO/S3) */
  url: z.string().url(),
  headers: z.record(z.string(), z.string()).default({}),
  expiresAt: IsoDate,
});
export type UploadTicket = z.infer<typeof UploadTicket>;

/* ─────────────────────────── brief (mirrors the website form) ─────────────────────────── */

export const SERVICES = ['website', 'video', 'presentation'] as const;
export const BUDGETS = ['unsure', 'lt500', '500-1000', '1000-2000'] as const;
export const DEADLINES = ['flexible', 'month', '2weeks', 'asap'] as const;
export type Service = (typeof SERVICES)[number];
export type Budget = (typeof BUDGETS)[number];
export type Deadline = (typeof DEADLINES)[number];

export const BriefInput = z.object({
  service: z.enum(SERVICES),
  budget: z.enum(BUDGETS),
  deadline: z.enum(DEADLINES),
  name: z.string().trim().max(LIMITS.name).optional(),
  details: z.string().trim().max(LIMITS.details).optional(),
  files: z.array(FileRef).max(LIMITS.files).default([]),
  locale: Locale,
});
export type BriefInput = z.input<typeof BriefInput>;
export type Brief = z.output<typeof BriefInput>;

export const BriefReceipt = z.object({
  refCode: z.string().regex(REF_CODE_RE),
  createdAt: IsoDate,
});
export type BriefReceipt = z.infer<typeof BriefReceipt>;

/* ─────────────────────────── project & milestones ─────────────────────────── */

export const MILESTONE_KEYS = ['brief', 'discovery', 'design', 'build', 'review', 'delivered'] as const;
export type MilestoneKey = (typeof MILESTONE_KEYS)[number];
export const PROJECT_KINDS = ['website', 'video', 'presentation'] as const;
export type ProjectKind = (typeof PROJECT_KINDS)[number];

export const Milestone = z.object({
  key: z.enum(MILESTONE_KEYS),
  status: z.enum(['done', 'current', 'upcoming']),
  dueDate: IsoDate.optional(),
  approvedAt: IsoDate.optional(),
  /** client rating 1–5 given at approval */
  rating: z.number().int().min(1).max(5).optional(),
});
export type Milestone = z.infer<typeof Milestone>;

export const Project = z.object({
  id: Id,
  code: z.string().regex(PROJECT_CODE_RE),
  title: z.string().max(LIMITS.title),
  clientName: z.string().max(LIMITS.name),
  kind: z.enum(PROJECT_KINDS),
  status: z.enum(['active', 'paused', 'delivered']),
  milestones: z.array(Milestone).length(MILESTONE_KEYS.length),
  percentDone: z.number().min(0).max(100),
  unread: z.object({ chat: z.number().int().min(0), tasks: z.number().int().min(0) }),
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type Project = z.infer<typeof Project>;

export const LinkResult = z.object({ token: z.string(), project: Project });
export type LinkResult = z.infer<typeof LinkResult>;

/* ─────────────────────────── tasks (Jira-style, client view) ─────────────────────────── */

export const TASK_STATUSES = ['todo', 'in_progress', 'client_review', 'done'] as const;
export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export const TASK_LABELS = ['design', 'content', 'dev', 'video', 'revision'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type TaskLabel = (typeof TASK_LABELS)[number];

export const ChecklistItem = z.object({
  id: Id,
  text: z.string().max(200),
  done: z.boolean(),
  /** clients may only tick items assigned to them */
  assignee: Role,
});
export type ChecklistItem = z.infer<typeof ChecklistItem>;

export const Task = z.object({
  id: Id,
  /** human key, e.g. VZ-12 */
  key: z.string().regex(/^VZ-\d+$/),
  projectId: Id,
  milestoneKey: z.enum(MILESTONE_KEYS).optional(),
  title: z.string().max(LIMITS.title),
  description: z.string().max(LIMITS.details).optional(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(PRIORITIES),
  labels: z.array(z.enum(TASK_LABELS)),
  assignee: Role,
  dueDate: IsoDate.optional(),
  checklist: z.array(ChecklistItem),
  attachments: z.array(FileRef).default([]),
  /** a "flag, not a column" — must carry a reason */
  blockedReason: z.string().max(200).optional(),
  /** client-created request in the Requests lane */
  isRequest: z.boolean().default(false),
  requestState: z.enum(['pending', 'accepted', 'declined']).optional(),
  declineReason: z.string().max(LIMITS.note).optional(),
  order: z.number(),
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type Task = z.infer<typeof Task>;

export const CreateRequest = z.object({
  title: z.string().trim().min(3).max(LIMITS.title),
  description: z.string().trim().max(LIMITS.details).optional(),
});
export type CreateRequest = z.infer<typeof CreateRequest>;

/** What a client may do to a task. Anything else is rejected server-side. */
export const TaskAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('approve') }), // only from client_review → done
  z.object({ action: z.literal('changes'), note: z.string().trim().min(1).max(LIMITS.note) }), // client_review → in_progress
  z.object({ action: z.literal('toggle_check'), checklistId: Id, done: z.boolean() }),
]);
export type TaskAction = z.infer<typeof TaskAction>;

/* ─────────────────────────── milestone feedback ─────────────────────────── */

export const MilestoneFeedback = z
  .object({
    type: z.enum(['approve', 'changes']),
    note: z.string().trim().max(LIMITS.note).optional(),
    attachments: z.array(FileRef).max(LIMITS.files).default([]),
    rating: z.number().int().min(1).max(5).optional(),
  })
  .refine((v) => v.type === 'approve' || !!v.note, { message: 'note required for changes', path: ['note'] });
export type MilestoneFeedback = z.input<typeof MilestoneFeedback>;

/* ─────────────────────────── files ─────────────────────────── */

export const FileItem = z.object({
  id: Id,
  projectId: Id,
  milestoneKey: z.enum(MILESTONE_KEYS).optional(),
  name: z.string(),
  type: z.string(),
  size: z.number().int().nonnegative(),
  /** short-lived signed GET url */
  url: z.string().url(),
  thumbUrl: z.string().url().optional(),
  uploadedBy: Role,
  kind: z.enum(['deliverable', 'upload']),
  version: z.number().int().min(1).default(1),
  createdAt: IsoDate,
});
export type FileItem = z.infer<typeof FileItem>;

export const AddFile = FileRef.extend({ milestoneKey: z.enum(MILESTONE_KEYS).optional() });
export type AddFile = z.infer<typeof AddFile>;

/* ─────────────────────────── chat / feedback threads ─────────────────────────── */

export const THREAD_KINDS = ['task', 'milestone', 'file', 'message'] as const;
export const ThreadRef = z.object({ kind: z.enum(THREAD_KINDS), id: Id });
export type ThreadRef = z.infer<typeof ThreadRef>;

/** Pinned feedback: x/y are 0–1 fractions on an image; t seconds on a video; page on a PDF/deck. */
export const Pin = z.object({
  fileId: Id,
  n: z.number().int().min(1),
  x: z.number().min(0).max(1).optional(),
  y: z.number().min(0).max(1).optional(),
  t: z.number().min(0).optional(),
  page: z.number().int().min(1).optional(),
});
export type Pin = z.infer<typeof Pin>;

export const Reaction = z.object({ emoji: z.string().max(8), by: z.array(Role) });
export type Reaction = z.infer<typeof Reaction>;

export const QUICK_REACTIONS = ['👍', '✅', '👀', '❤️'] as const;

export const Message = z.object({
  id: Id,
  projectId: Id,
  threadParent: ThreadRef.nullable(),
  author: Role,
  authorName: z.string().max(LIMITS.name),
  body: z.string().max(LIMITS.message),
  attachments: z.array(FileRef).default([]),
  mentions: z.array(Role).default([]),
  reactions: z.array(Reaction).default([]),
  pin: Pin.optional(),
  resolved: z.boolean().default(false),
  pinned: z.boolean().default(false),
  editedAt: IsoDate.optional(),
  /** per-recipient "seen" receipt */
  seenByOther: z.boolean().default(false),
  clientMsgId: z.string().min(8).max(64),
  createdAt: IsoDate,
});
export type Message = z.infer<typeof Message>;

export const SendMessage = z.object({
  /** idempotency key — retries never duplicate */
  clientMsgId: z.string().min(8).max(64),
  body: z.string().trim().min(1).max(LIMITS.message),
  threadParent: ThreadRef.nullable().default(null),
  attachments: z.array(FileRef).max(LIMITS.files).default([]),
  mentions: z.array(Role).default([]),
  pin: Pin.optional(),
});
export type SendMessage = z.input<typeof SendMessage>;

export const ListMessagesQuery = z.object({
  /** omit for the #general channel; set for a task/milestone/file thread */
  threadKind: z.enum(THREAD_KINDS).optional(),
  threadId: Id.optional(),
  /** ISO createdAt cursor — returns messages older than this */
  before: IsoDate.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ListMessagesQuery = z.input<typeof ListMessagesQuery>;

/* ─────────────────────────── activity ─────────────────────────── */

export const ACTIVITY_TYPES = [
  'task_moved',
  'task_completed',
  'file_uploaded',
  'milestone_approved',
  'milestone_changes',
  'comment_added',
  'request_created',
  'request_triaged',
  'digest',
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const Activity = z.object({
  id: Id,
  projectId: Id,
  actor: Actor,
  type: z.enum(ACTIVITY_TYPES),
  refId: Id.optional(),
  /** language-neutral facts; the app renders the sentence with i18n (taskKey, from, to, fileName, milestone…) */
  meta: z.record(z.string(), z.string()).default({}),
  createdAt: IsoDate,
});
export type Activity = z.infer<typeof Activity>;

export const ListActivityQuery = z.object({
  type: z.enum(ACTIVITY_TYPES).optional(),
  before: IsoDate.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type ListActivityQuery = z.input<typeof ListActivityQuery>;

/* ─────────────────────────── overview, prefs, devices ─────────────────────────── */

export const ProjectOverview = z.object({
  project: Project,
  doneCount: z.number().int(),
  totalCount: z.number().int(),
  lastDone: z.array(z.object({ key: z.string(), title: z.string(), at: IsoDate })).max(3),
  next: z.array(z.object({ key: z.string(), title: z.string() })).max(3),
  /** tasks the client must act on: assigned to client, or in client_review */
  waitingOnMe: z.array(Task),
});
export type ProjectOverview = z.infer<typeof ProjectOverview>;

export const NotificationPrefs = z.object({
  level: z.enum(['all', 'mentions', 'none']),
  digest: z.boolean(),
  quietHours: z.object({
    enabled: z.boolean(),
    /** HH:mm, Asia/Qatar */
    from: z.string().regex(/^\d{2}:\d{2}$/),
    to: z.string().regex(/^\d{2}:\d{2}$/),
  }),
});
export type NotificationPrefs = z.infer<typeof NotificationPrefs>;
export const DEFAULT_PREFS: NotificationPrefs = {
  level: 'mentions',
  digest: true,
  quietHours: { enabled: true, from: '22:00', to: '08:00' },
};

export const DeviceRegistration = z.object({
  /** native FCM token from expo-notifications getDevicePushTokenAsync */
  token: z.string().min(10).max(4096),
  projectId: Id,
  locale: Locale,
  platform: z.literal('android'),
});
export type DeviceRegistration = z.infer<typeof DeviceRegistration>;

/* ─────────────────────────── API errors ─────────────────────────── */

export const ERROR_CODES = [
  'invalid', // 400 — body failed validation
  'unauthorized', // 401 — missing/expired token
  'forbidden', // 403 — action not allowed for clients
  'not_found', // 404 — also unknown project code
  'conflict', // 409
  'too_large', // 413
  'rate_limited', // 429
  'server', // 5xx
  'offline', // client-side: no network
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const ErrorBody = z.object({ error: z.enum(ERROR_CODES), message: z.string().optional() });
export type ErrorBody = z.infer<typeof ErrorBody>;
