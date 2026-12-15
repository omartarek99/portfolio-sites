import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { btn, localePath } from '@/components/marketing/site'
import arMarketing from '@/i18n/messages/ar/marketing.json'
import enMarketing from '@/i18n/messages/en/marketing.json'
import { Analytics, type AnalyticsData } from '@/components/portal/Analytics'
import { AutoRefresh } from '@/components/portal/AutoRefresh'
import { ClientSelect } from '@/components/portal/ClientSelect'
import { DashboardTitle } from '@/components/portal/DashboardNav'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { createProject } from '@/lib/portal/actions'
import { SERVICES } from '@/lib/portal/request'
import { currentUser } from '@/lib/portal/auth'
import { db, isStaff, TASK_STATUSES, type TaskStatus } from '@/lib/portal/db'
import { addTask, deleteTask, moveTask } from '@/lib/portal/team'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('portal'))('team.title'), robots: { index: false } }
}

type Task = {
  id: string
  title: string
  detail: string
  status: TaskStatus
  due: Date | null
  overdue: boolean
  assignee_id: string | null
  assignee: string | null
  project: string | null
  created_by: string | null
}
type Project = {
  id: string
  name: string
  blurb: string
  created: Date
  status: 'requested' | 'active' | 'declined'
  client: string | null
  done: number
  total: number
  progress: number
  service: string | null
}
type Person = { id: string; name: string; email: string; role: 'admin' | 'team' | 'client' }

const glassField =
  'vz-glass-field mt-1 block w-full px-3 py-2 text-base outline-none transition focus:border-fg/40'
const chip = 'rounded-full border border-fg/15 px-2.5 py-0.5 text-xs'

type Counts = Omit<AnalyticsData['kpis'], 'acceptance' | 'progress'>
type Month = AnalyticsData['months'][number]

/** Older requests saved their service only as the first words of the blurb, in either language. */
function serviceOf(p: Project): string | null {
  if (p.service) return p.service
  return (
    SERVICES.find((key) =>
      [enMarketing, arMarketing].some((m) => p.blurb.startsWith(m.enquiry.form.services[key])),
    ) ?? null
  )
}

/** The Vizo team's own workspace: task board, every client project, the team and new enquiries. */
export default async function TeamDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ who?: string }>
}) {
  const [t, locale, user, { who: whoParam }] = await Promise.all([
    getTranslations('portal'),
    getLocale(),
    currentUser(),
    searchParams,
  ])
  if (!user) redirect(localePath(locale, '/login'))
  if (!isStaff(user)) notFound()
  const isAdmin = user.role === 'admin'
  const sql = await db()
  // Read together: each query is its own round trip to the database.
  const [tasks, projects, people] = (await Promise.all([
    sql`
      select t.id, t.title, t.detail, t.status, t.due, coalesce(t.due < current_date, false) as overdue,
        t.assignee_id, a.name as assignee, p.name as project, t.created_by
      from tasks t left join users a on a.id = t.assignee_id left join projects p on p.id = t.project_id
      order by t.due is null, t.due, t.created desc`,
    sql`
      select p.id, p.name, p.blurb, p.created, p.status, u.name as client,
        count(m.id) filter (where m.status = 'done')::int as done, count(m.id)::int as total, p.progress, p.service
      from projects p left join users u on u.id = p.client_id left join milestones m on m.project_id = p.id
      group by p.id, u.name order by p.status = 'requested' desc, p.created desc`,
    sql`select id, name, email, role from users where role in ('admin', 'team') order by role <> 'admin', name`,
  ])) as [Task[], Project[], Person[]]

  // The admin's analytics: a few counts straight from the tables, the rest from the rows above.
  const [counts, months] = isAdmin
    ? ((await Promise.all([
        sql`
          select
            (select count(*)::int from users where role = 'client') as customers,
            (select count(*)::int from users where role = 'client' and created >= date_trunc('month', now())) as "customersNew",
            (select count(*)::int from projects) as projects,
            (select count(*)::int from projects where created >= date_trunc('month', now())) as "projectsNew",
            (select count(*)::int from leads) as leads,
            (select count(*)::int from leads where created >= date_trunc('month', now())) as "leadsNew",
            (select count(*)::int from tasks where status <> 'done' and due < current_date) as overdue,
            (select count(*)::int from messages where created > now() - interval '30 days') as messages`,
        sql`
          select to_char(m, 'YYYY-MM') as month,
            (select count(*)::int from projects where date_trunc('month', created) = m) as projects,
            (select count(*)::int from leads where date_trunc('month', created) = m) as leads
          from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m
          order by m`,
      ])) as [Counts[], Month[]])
    : [[], []]

  const requests = projects.filter((p) => p.status === 'requested')
  const team = people.filter((p) => p.role !== 'client')
  const open = tasks.filter((task) => task.status !== 'done')
  // The board for one person (?who=<id>), or for everyone.
  const who = team.find((p) => p.id === whoParam)?.id ?? null
  const board = who ? tasks.filter((task) => task.assignee_id === who) : tasks
  const filters = [
    { id: null, name: t('team.tasks.everyone'), open: open.length },
    ...team.map((p) => ({
      id: p.id,
      name: p.id === user.id ? `${p.name} · ${t('team.members.you')}` : p.name,
      open: open.filter((task) => task.assignee_id === p.id).length,
    })),
  ]
  const stats: { label: string; value: number; href?: string }[] = [
    { label: t('team.stats.open'), value: open.length },
    { label: t('team.stats.mine'), value: open.filter((task) => task.assignee_id === user.id).length },
    { label: t('team.stats.projects'), value: projects.filter((p) => p.status === 'active').length },
    { label: t('team.stats.requests'), value: requests.length, href: '/dashboard/requests' },
  ]
  let analytics: AnalyticsData | null = null
  if (isAdmin && counts[0]) {
    const marketing = await getTranslations('marketing.enquiry.form.services')
    const active = projects.filter((p) => p.status === 'active')
    const declined = projects.filter((p) => p.status === 'declined').length
    const progress = (p: Project) => (p.total ? (p.done / p.total) * 100 : p.progress)
    const services = SERVICES.map((key) => ({
      key,
      label: marketing(key),
      count: projects.filter((p) => serviceOf(p) === key).length,
    }))
    analytics = {
      kpis: {
        ...counts[0],
        acceptance: active.length + declined ? (active.length / (active.length + declined)) * 100 : null,
        progress: active.length ? active.reduce((sum, p) => sum + progress(p), 0) / active.length : null,
      },
      months,
      status: { requested: requests.length, active: active.length, declined },
      services: services.sort((a, b) => b.count - a.count),
      workload: team.map((p) => ({
        name: p.name,
        open: tasks.filter((task) => task.assignee_id === p.id && task.status !== 'done').length,
        done: tasks.filter((task) => task.assignee_id === p.id && task.status === 'done').length,
      })),
    }
  }
  const date = (value: Date) => new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'short' })

  return (
    <div>
      <AutoRefresh seconds={15} />

      <DashboardTitle
        title={t('team.title')}
        subtitle={`${t('team.hello', { name: user.name })} · ${t(`team.role.${user.role}`)}`}
      />

      {analytics && <Analytics data={analytics} />}

      <ul className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => {
          const body = (
            <>
              <span className="block text-3xl font-semibold tabular-nums">{s.value}</span>
              <span className="text-fg/65 mt-1 block text-sm">{s.label}</span>
            </>
          )
          return (
            <li key={s.label}>
              {s.href && isAdmin ? (
                <a
                  href={localePath(locale, s.href)}
                  className="vz-glass hover:border-fg/25 block h-full p-5 transition"
                >
                  {body}
                </a>
              ) : (
                <div className="vz-glass h-full p-5">{body}</div>
              )}
            </li>
          )
        })}
      </ul>

      {/* Task board */}
      <section className="vz-glass mb-6 p-6" aria-labelledby="tasks-title">
        <h2 id="tasks-title" className="mb-4 text-xl font-medium">
          {t('team.tasks.title')}
        </h2>
        <ul className="mb-5 flex flex-wrap gap-2" aria-label={t('team.tasks.byPerson')}>
          {filters.map((p) => {
            const current = p.id === who
            return (
              <li key={p.id ?? 'everyone'}>
                <a
                  href={localePath(locale, p.id ? `/dashboard?who=${p.id}` : '/dashboard')}
                  aria-current={current ? 'page' : undefined}
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition ${
                    current ? 'border-fg bg-fg text-vz-bg' : 'border-fg/15 hover:border-fg/35'
                  }`}
                >
                  {p.name}
                  <span className="tabular-nums opacity-70">{p.open}</span>
                </a>
              </li>
            )
          })}
        </ul>
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr_1fr_17rem]">
          {TASK_STATUSES.map((column) => {
            const items = board.filter((task) => task.status === column)
            return (
              <div key={column} className="min-w-0">
                <h3 className="text-fg/70 mb-2 flex items-center justify-between text-sm font-medium">
                  {t(`team.tasks.status.${column}`)}
                  <span className={chip}>{items.length}</span>
                </h3>
                <ul className="space-y-3">
                  {items.length === 0 && <li className="text-fg/50 text-sm">{t('team.tasks.empty')}</li>}
                  {items.map((task) => (
                    <li key={task.id} className="vz-glass-soft p-4 text-sm">
                      <p className="font-medium" dir="auto">
                        {task.title}
                      </p>
                      {task.detail && (
                        <p className="text-fg/70 mt-1 whitespace-pre-wrap" dir="auto">
                          {task.detail}
                        </p>
                      )}
                      <p className="mt-3 flex flex-wrap gap-1.5">
                        <span className={chip}>{task.assignee ?? t('team.tasks.nobody')}</span>
                        {task.project && (
                          <span className={chip} dir="auto">
                            {task.project}
                          </span>
                        )}
                        {task.due && (
                          <span
                            className={`${chip} ${task.overdue && task.status !== 'done' ? 'border-vz-danger/50 text-vz-danger' : ''}`}
                          >
                            {t('team.tasks.due', { date: date(task.due) })}
                          </span>
                        )}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {TASK_STATUSES.filter((s) => s !== task.status).map((s) => (
                          <form key={s} action={moveTask}>
                            <input type="hidden" name="taskId" value={task.id} />
                            <input type="hidden" name="status" value={s} />
                            <SubmitButton className="hover:bg-fg/10 border-fg/15 rounded-md border px-2.5 py-1 text-xs transition">
                              {t(`team.tasks.to.${s}`)}
                            </SubmitButton>
                          </form>
                        ))}
                        {(isAdmin || task.created_by === user.id) && (
                          <form action={deleteTask}>
                            <input type="hidden" name="taskId" value={task.id} />
                            <SubmitButton
                              confirm={t('team.tasks.confirm')}
                              className="text-fg/60 hover:text-vz-danger rounded-md px-2 py-1 text-xs transition"
                            >
                              {t('team.tasks.delete')}
                            </SubmitButton>
                          </form>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}

          <form action={addTask} className="vz-glass-soft space-y-3 self-start p-4">
            <h3 className="font-medium">{t('team.tasks.new')}</h3>
            <label className="block text-sm">
              {t('team.tasks.name')}
              <input name="title" required maxLength={120} className={glassField} />
            </label>
            <label className="block text-sm">
              {t('team.tasks.detail')}
              <textarea name="detail" maxLength={600} rows={2} className={glassField} />
            </label>
            <label className="block text-sm">
              {t('team.tasks.assignee')}
              <select name="assigneeId" defaultValue={who ?? user.id} className={glassField}>
                <option value="">{t('team.tasks.nobody')}</option>
                {team.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              {t('team.tasks.project')}
              <select name="projectId" defaultValue="" className={glassField}>
                <option value="">{t('team.tasks.noProject')}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              {t('team.tasks.dueLabel')}
              <input name="due" type="date" className={glassField} />
            </label>
            <SubmitButton className={`${btn.primary} w-full`}>{t('team.tasks.add')}</SubmitButton>
          </form>
        </div>
      </section>

      <div>
        {/* Every client project */}
        <section className="vz-glass p-6" aria-labelledby="projects-title">
          <h2 id="projects-title" className="mb-4 text-xl font-medium">
            {t('team.projects.title')}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {projects.length === 0 && <li className="text-fg/60 text-sm">{t('team.projects.empty')}</li>}
            {projects.map((p) => {
              const body = (
                <>
                  <span className="block font-medium" dir="auto">
                    {p.name}
                  </span>
                  <span className="text-fg/65 block text-sm">{p.client ?? t('team.projects.noClient')}</span>
                  {p.status === 'active' ? (
                    <>
                      <span className="bg-fg/10 mt-3 block h-1.5 overflow-hidden rounded-full">
                        <span
                          className="block h-full bg-[linear-gradient(90deg,#2e5bff,#8b5cf6)]"
                          style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }}
                        />
                      </span>
                      <span className="text-fg/65 mt-2 block text-xs">
                        {t('home.progress', { done: p.done, total: p.total })}
                      </span>
                    </>
                  ) : (
                    <span className={`${chip} mt-3 inline-block`}>{t(`request.status.${p.status}`)}</span>
                  )}
                </>
              )
              return (
                <li key={p.id}>
                  {/* Only the admin can open a client project; team members see the overview. */}
                  {isAdmin ? (
                    <a
                      href={localePath(locale, `/portal/${p.id}`)}
                      className="vz-glass-soft hover:border-fg/25 block p-4 transition"
                    >
                      {body}
                    </a>
                  ) : (
                    <div className="vz-glass-soft p-4">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>

          {isAdmin && (
            <form action={createProject} className="vz-glass-soft mt-6 grid gap-3 p-4 sm:grid-cols-2">
              <h3 className="font-medium sm:col-span-2">{t('home.new.title')}</h3>
              <label className="block text-sm">
                {t('home.new.name')}
                <input name="name" required maxLength={100} className={glassField} />
              </label>
              <label className="block text-sm">
                {t('project.client')}
                <ClientSelect className={glassField} />
              </label>
              <label className="block text-sm sm:col-span-2">
                {t('home.new.blurb')}
                <textarea name="blurb" maxLength={400} rows={2} className={glassField} />
              </label>
              <SubmitButton className={`${btn.primary} sm:col-span-2`}>{t('home.new.create')}</SubmitButton>
            </form>
          )}
        </section>
      </div>
    </div>
  )
}
