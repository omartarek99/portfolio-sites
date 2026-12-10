/**
 * Demo project ("Al Fanar Bakery website") — realistic, bilingual, deterministic for a given `now`.
 * Used by: the API seed script, the app's offline demo adapter, Maestro tests and store screenshots.
 * Code `BAKE24` links the demo project in the app.
 */
import { SITE_URL } from './content';
import { percentDone } from './logic';
import {
  DEFAULT_PREFS,
  type Activity,
  type FileItem,
  type Locale,
  type Message,
  type NotificationPrefs,
  type Project,
  type Task,
} from './schemas';

export const DEMO_CODE = 'BAKE24';
export const DEMO_PROJECT_ID = 'prj_demo';

export interface DemoData {
  project: Project;
  tasks: Task[];
  messages: Message[];
  files: FileItem[];
  activity: Activity[];
  prefs: NotificationPrefs;
}

const MIN = 60_000;
const DAY = 86_400_000;

export function demoData(locale: Locale = 'en', now: Date = new Date()): DemoData {
  const ar = locale === 'ar';
  const T = (en: string, a: string) => (ar ? a : en);
  const ago = (min: number) => new Date(now.getTime() - min * MIN).toISOString();
  const inDays = (d: number) => new Date(now.getTime() + d * DAY).toISOString();
  const pid = DEMO_PROJECT_ID;
  const clientName = T('Fatima', 'فاطمة');

  /* ── tasks ── */
  const task = (n: number, o: Partial<Task> & Pick<Task, 'title' | 'status' | 'priority' | 'assignee'>): Task => ({
    id: `tsk_${n}`,
    key: `VZ-${n}`,
    projectId: pid,
    labels: [],
    checklist: [],
    attachments: [],
    isRequest: false,
    order: n,
    createdAt: ago(DAY / MIN * 9 - n * 60),
    updatedAt: ago(n * 90),
    ...o,
  });
  const item = (id: string, text: string, done: boolean, assignee: 'omar' | 'client' = 'omar') => ({ id, text, done, assignee });

  const tasks: Task[] = [
    task(1, {
      title: T('Send your logo and bakery photos', 'أرسل شعار المخبز وصور المنتجات'),
      description: T('A transparent PNG or SVG logo, plus photos of your 10 best sellers.', 'شعار بصيغة PNG شفافة أو SVG، مع صور لأفضل 10 منتجات لديك.'),
      status: 'todo', priority: 'high', assignee: 'client', labels: ['content'], milestoneKey: 'design', dueDate: inDays(2),
      checklist: [item('c1', T('Logo (PNG or SVG)', 'الشعار (PNG أو SVG)'), true, 'client'), item('c2', T('Photos of 10 best sellers', 'صور لأفضل 10 منتجات'), false, 'client')],
    }),
    task(2, {
      title: T('Homepage hero design', 'تصميم القسم الرئيسي للصفحة الرئيسية'),
      description: T('First visual direction for the top of the homepage. Please review the draft.', 'الاتجاه البصري الأول لأعلى الصفحة الرئيسية. يرجى مراجعة المسودة.'),
      status: 'client_review', priority: 'high', assignee: 'omar', labels: ['design'], milestoneKey: 'design', dueDate: inDays(1),
    }),
    task(3, {
      title: T('Menu page layout', 'تصميم صفحة القائمة'),
      status: 'in_progress', priority: 'medium', assignee: 'omar', labels: ['design'], milestoneKey: 'design', dueDate: inDays(4),
      checklist: [item('c1', T('Categories', 'التصنيفات'), true), item('c2', T('Item cards', 'بطاقات المنتجات'), true), item('c3', T('Mobile layout', 'التصميم للجوال'), false)],
    }),
    task(4, {
      title: T('Review the Arabic copy', 'مراجعة النص العربي'),
      status: 'todo', priority: 'medium', assignee: 'client', labels: ['content'], milestoneKey: 'design', dueDate: inDays(4),
    }),
    task(5, { title: T('Brand colours and fonts', 'ألوان الهوية والخطوط'), status: 'done', priority: 'medium', assignee: 'omar', labels: ['design'], milestoneKey: 'discovery' }),
    task(6, { title: T('Sitemap and page list', 'خريطة الموقع وقائمة الصفحات'), status: 'done', priority: 'medium', assignee: 'omar', labels: ['dev'], milestoneKey: 'discovery' }),
    task(7, { title: T('Discovery call notes', 'ملاحظات مكالمة التعرّف'), status: 'done', priority: 'low', assignee: 'omar', milestoneKey: 'brief' }),
    task(8, {
      title: T('WhatsApp order button', 'زر الطلب عبر واتساب'),
      status: 'todo', priority: 'medium', assignee: 'omar', labels: ['dev'], milestoneKey: 'build',
      blockedReason: T('Waiting for client content', 'بانتظار محتوى العميل'),
    }),
    task(9, { title: T('Contact page', 'صفحة التواصل'), status: 'todo', priority: 'low', assignee: 'omar', labels: ['dev'], milestoneKey: 'build' }),
    task(10, {
      title: T('Can we make the hero background warmer?', 'هل يمكن جعل خلفية القسم الرئيسي أدفأ؟'),
      status: 'todo', priority: 'medium', assignee: 'omar', labels: ['revision'], isRequest: true, requestState: 'pending', milestoneKey: 'design',
      updatedAt: ago(110),
    }),
    task(11, { title: T('Gallery page', 'صفحة المعرض'), status: 'todo', priority: 'low', assignee: 'omar', labels: ['design'], milestoneKey: 'build' }),
    task(12, { title: T('Launch checklist', 'قائمة الإطلاق'), status: 'todo', priority: 'medium', assignee: 'omar', labels: ['dev'], milestoneKey: 'delivered' }),
  ];

  /* ── project ── */
  const project: Project = {
    id: pid,
    code: DEMO_CODE,
    title: T('Al Fanar Bakery website', 'موقع مخبز الفنار'),
    clientName,
    kind: 'website',
    status: 'active',
    milestones: [
      { key: 'brief', status: 'done', approvedAt: ago(9 * DAY / MIN), rating: 5 },
      { key: 'discovery', status: 'done', approvedAt: ago(6 * DAY / MIN), rating: 5 },
      { key: 'design', status: 'current', dueDate: inDays(5) },
      { key: 'build', status: 'upcoming', dueDate: inDays(14) },
      { key: 'review', status: 'upcoming', dueDate: inDays(19) },
      { key: 'delivered', status: 'upcoming', dueDate: inDays(23) },
    ],
    percentDone: percentDone(tasks),
    unread: { chat: 2, tasks: 1 },
    createdAt: ago(10 * DAY / MIN),
    updatedAt: ago(90),
  };

  /* ── files ── (images re-use the studio's own showcase shots as stand-ins) */
  const file = (id: string, o: Partial<FileItem> & Pick<FileItem, 'name' | 'type' | 'url' | 'uploadedBy' | 'kind'>): FileItem => ({
    id, projectId: pid, size: 240_000, version: 1, createdAt: ago(200), ...o,
  });
  const files: FileItem[] = [
    file('fil_hero_v1', { name: 'hero-v1.jpg', type: 'image/jpeg', url: `${SITE_URL}/showcase/datebook.jpg`, thumbUrl: `${SITE_URL}/showcase/datebook.jpg`, uploadedBy: 'omar', kind: 'deliverable', milestoneKey: 'design', size: 412_000, createdAt: ago(185) }),
    file('fil_menu_wire', { name: 'menu-wireframe.jpg', type: 'image/jpeg', url: `${SITE_URL}/showcase/dayslip.jpg`, thumbUrl: `${SITE_URL}/showcase/dayslip.jpg`, uploadedBy: 'omar', kind: 'deliverable', milestoneKey: 'design', size: 365_000, createdAt: ago(400) }),
    file('fil_brand_pdf', { name: 'brand-guide.pdf', type: 'application/pdf', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', uploadedBy: 'omar', kind: 'deliverable', milestoneKey: 'discovery', size: 88_000, createdAt: ago(DAY / MIN * 6) }),
    file('fil_photos', { name: 'bakery-photos.jpg', type: 'image/jpeg', url: `${SITE_URL}/showcase/partscout.jpg`, thumbUrl: `${SITE_URL}/showcase/partscout.jpg`, uploadedBy: 'client', kind: 'upload', milestoneKey: 'design', size: 1_900_000, createdAt: ago(DAY / MIN * 3) }),
  ];

  /* ── messages (oldest → newest here; the API serves newest-first) ── */
  const msg = (n: number, o: Partial<Message> & Pick<Message, 'author' | 'body' | 'createdAt'>): Message => ({
    id: `msg_${n}`, projectId: pid, threadParent: null,
    authorName: o.author === 'omar' ? 'Omar' : clientName,
    attachments: [], mentions: [], reactions: [], resolved: false, pinned: false, seenByOther: true,
    clientMsgId: `demo-msg-${String(n).padStart(3, '0')}`, ...o,
  });
  const messages: Message[] = [
    msg(1, { author: 'omar', createdAt: ago(9 * DAY / MIN), body: T('Welcome to your project space, Fatima! Everything about the bakery website lives here — tasks, files and feedback.', 'أهلًا بكِ في مساحة مشروعك يا فاطمة! كل ما يخص موقع المخبز هنا: المهام والملفات والملاحظات.') }),
    msg(2, { author: 'client', createdAt: ago(9 * DAY / MIN - 30), body: T('Thanks Omar! Excited to see the first design.', 'شكرًا عمر! متحمسة لرؤية التصميم الأول.') }),
    msg(3, { author: 'omar', createdAt: ago(6 * DAY / MIN), pinned: true, body: T('Brand colours: warm cream #F6E9D2 and deep brown #3B2314. Final site address will be alfanar.qa', 'ألوان الهوية: كريمي دافئ #F6E9D2 وبني داكن #3B2314. عنوان الموقع النهائي سيكون alfanar.qa') }),
    msg(4, { author: 'omar', createdAt: ago(180), mentions: ['client'], body: T('@client the hero design is ready for your review — see VZ-2.', '@client تصميم القسم الرئيسي جاهز لمراجعتك — راجعي VZ-2.'), seenByOther: false }),
    msg(5, { author: 'client', createdAt: ago(120), body: T('Looks great ✅ Can we try a warmer background?', 'يبدو رائعًا ✅ هل نجرّب خلفية أدفأ؟'), reactions: [{ emoji: '👍', by: ['omar'] }] }),
    msg(6, { author: 'omar', createdAt: ago(90), body: T('Sure — added it as a request (VZ-10). I will test two options.', 'بالتأكيد — أضفتُه كطلب (VZ-10). سأجرّب خيارين.'), seenByOther: false }),
    /* thread on VZ-2 with pinned feedback */
    msg(7, { author: 'client', createdAt: ago(100), threadParent: { kind: 'task', id: 'tsk_2' }, body: T('The headline is a bit small on mobile.', 'العنوان صغير قليلًا على الجوال.'), pin: { fileId: 'fil_hero_v1', n: 1, x: 0.42, y: 0.31 } }),
    msg(8, { author: 'omar', createdAt: ago(95), threadParent: { kind: 'task', id: 'tsk_2' }, body: T('Good catch — I will raise it from 28 to 34 px.', 'ملاحظة جيدة — سأرفعه من 28 إلى 34 بكسل.'), reactions: [{ emoji: '✅', by: ['client'] }] }),
    msg(9, { author: 'client', createdAt: ago(85), threadParent: { kind: 'task', id: 'tsk_2' }, resolved: true, body: T('The logo overlaps the menu icon.', 'الشعار يتداخل مع أيقونة القائمة.'), pin: { fileId: 'fil_hero_v1', n: 2, x: 0.12, y: 0.08 } }),
  ];

  /* ── activity (newest first) ── */
  const act = (n: number, minutesAgo: number, o: Pick<Activity, 'actor' | 'type'> & Partial<Activity>): Activity => ({
    id: `act_${n}`, projectId: pid, meta: {}, createdAt: ago(minutesAgo), ...o,
  });
  const activity: Activity[] = [
    act(1, 85, { actor: 'client', type: 'comment_added', refId: 'tsk_2', meta: { taskKey: 'VZ-2' } }),
    act(2, 110, { actor: 'client', type: 'request_created', refId: 'tsk_10', meta: { taskKey: 'VZ-10', title: tasks[9]!.title } }),
    act(3, 180, { actor: 'omar', type: 'task_moved', refId: 'tsk_2', meta: { taskKey: 'VZ-2', from: 'in_progress', to: 'client_review' } }),
    act(4, 185, { actor: 'omar', type: 'file_uploaded', refId: 'fil_hero_v1', meta: { fileName: 'hero-v1.jpg' } }),
    act(5, 4 * DAY / MIN, { actor: 'omar', type: 'task_completed', refId: 'tsk_5', meta: { taskKey: 'VZ-5', title: tasks[4]!.title } }),
    act(6, 6 * DAY / MIN, { actor: 'client', type: 'milestone_approved', meta: { milestone: 'discovery', rating: '5' } }),
    act(7, 6 * DAY / MIN + 60, { actor: 'omar', type: 'task_completed', refId: 'tsk_6', meta: { taskKey: 'VZ-6', title: tasks[5]!.title } }),
    act(8, 7 * DAY / MIN, { actor: 'system', type: 'digest', meta: { done: '3', next: '2', needed: '3' } }),
  ];

  return { project, tasks, messages, files, activity, prefs: DEFAULT_PREFS };
}
