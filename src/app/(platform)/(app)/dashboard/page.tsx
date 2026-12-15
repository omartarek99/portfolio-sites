import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { localePath } from '@/components/marketing/site'
import arMarketing from '@/i18n/messages/ar/marketing.json'
import enMarketing from '@/i18n/messages/en/marketing.json'
import { Analytics, type AnalyticsData } from '@/components/portal/Analytics'
import { AutoRefresh } from '@/components/portal/AutoRefresh'
import { DashboardTitle } from '@/components/portal/DashboardNav'
import { SERVICES } from '@/lib/portal/request'
import { currentUser } from '@/lib/portal/auth'
import { db, isStaff, type TaskStatus } from '@/lib/portal/db'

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
export default async function TeamDashboardPage() {
  const [t, locale, user] = await Promise.all([getTranslations('portal'), getLocale(), currentUser()])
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
  const stats: { label: string; value: number; href?: string }[] = [
    { label: t('team.stats.open'), value: open.length, href: '/dashboard/tasks' },
    {
      label: t('team.stats.mine'),
      value: open.filter((task) => task.assignee_id === user.id).length,
      href: `/dashboard/tasks?who=${user.id}`,
    },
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
              {s.href && (isAdmin || s.href.startsWith('/dashboard/tasks')) ? (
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
                      href={localePath(locale, `/dashboard/requests/${p.id}`)}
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
        </section>
      </div>
    </div>
  )
}
