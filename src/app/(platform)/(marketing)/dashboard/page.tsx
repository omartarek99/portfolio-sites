import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { ImagePlus, LogOut } from 'lucide-react'
import { btn, localePath, Wrap } from '@/components/marketing/site'
import { AutoRefresh } from '@/components/portal/AutoRefresh'
import { ClientSelect } from '@/components/portal/ClientSelect'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { createProject, deleteLead, logout } from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'
import { db, isStaff, TASK_STATUSES, type TaskStatus } from '@/lib/portal/db'
import { contactHref } from '@/lib/portal/request'
import { addTask, deleteTask, makeAdmin, moveTask, setTeamRole } from '@/lib/portal/team'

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
}
type Person = { id: string; name: string; email: string; role: 'admin' | 'team' | 'client' }
type Lead = { id: string; name: string; contact: string; details: string; created: Date }

const glassField =
  'vz-glass-field mt-1 block w-full px-3 py-2 text-base outline-none transition focus:border-fg/40'
const chip = 'rounded-full border border-fg/15 px-2.5 py-0.5 text-xs'

/** The Vizo team's own workspace: task board, every client project, the team and new enquiries. */
export default async function TeamDashboardPage() {
  const [t, locale, user] = await Promise.all([getTranslations('portal'), getLocale(), currentUser()])
  if (!user) redirect(localePath(locale, '/login'))
  if (!isStaff(user)) notFound()
  const isAdmin = user.role === 'admin'
  const sql = await db()
  // Read together: each query is its own round trip to the database.
  const [tasks, projects, people, leads] = (await Promise.all([
    sql`
      select t.id, t.title, t.detail, t.status, t.due, coalesce(t.due < current_date, false) as overdue,
        t.assignee_id, a.name as assignee, p.name as project, t.created_by
      from tasks t left join users a on a.id = t.assignee_id left join projects p on p.id = t.project_id
      order by t.due is null, t.due, t.created desc`,
    sql`
      select p.id, p.name, p.blurb, p.created, p.status, u.name as client,
        count(m.id) filter (where m.status = 'done')::int as done, count(m.id)::int as total
      from projects p left join users u on u.id = p.client_id left join milestones m on m.project_id = p.id
      group by p.id, u.name order by p.status = 'requested' desc, p.created desc`,
    // Clients are listed only for the admin, who can add them to the team.
    sql`select id, name, email, role from users where role in ('admin', 'team') or ${isAdmin} order by role = 'client', name`,
    // Enquiries hold visitors' contact details: the admin sees them, the team only the count.
    isAdmin ? sql`select id, name, contact, details, created from leads order by created desc limit 50` : [],
  ])) as [Task[], Project[], Person[], Lead[]]

  const team = people.filter((p) => p.role !== 'client')
  const clients = people.filter((p) => p.role === 'client')
  const open = tasks.filter((task) => task.status !== 'done')
  const stats = [
    { label: t('team.stats.open'), value: open.length },
    { label: t('team.stats.mine'), value: open.filter((task) => task.assignee_id === user.id).length },
    { label: t('team.stats.projects'), value: projects.filter((p) => p.status === 'active').length },
    { label: t('team.stats.requests'), value: projects.filter((p) => p.status === 'requested').length },
  ]
  const requests = projects.filter((p) => p.status === 'requested')
  const date = (value: Date) => new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'short' })

  return (
    <Wrap className="vz-dash">
      <AutoRefresh seconds={15} />

      <header className="vz-glass mb-6 flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{t('team.title')}</h1>
          <p className="text-fg/65 mt-1 text-sm">
            {t('team.hello', { name: user.name })} · {t(`team.role.${user.role}`)}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {isAdmin && (
            <a href={localePath(locale, '/dashboard/showcase')} className={btn.primary}>
              <ImagePlus className="size-4" aria-hidden="true" />
              {t('team.showcase.open')}
            </a>
          )}
          <form action={logout}>
            <SubmitButton className={btn.ghost}>
              <LogOut className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              {t('home.logout')}
            </SubmitButton>
          </form>
        </div>
      </header>

      <ul className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label} className="vz-glass p-5">
            <span className="block text-3xl font-semibold tabular-nums">{s.value}</span>
            <span className="text-fg/65 mt-1 block text-sm">{s.label}</span>
          </li>
        ))}
      </ul>

      {/* What customers have asked for: project requests from the portal, and enquiries from the public form. */}
      <section className="vz-glass mb-6 p-6" aria-labelledby="requests-title">
        <h2 id="requests-title" className="mb-4 text-xl font-medium">
          {t('team.requests.title')}
        </h2>
        <div className={`grid gap-6 ${isAdmin ? 'lg:grid-cols-2' : ''}`}>
          <div className="min-w-0">
            <h3 className="text-fg/70 mb-2 flex items-center justify-between text-sm font-medium">
              {t('team.requests.projects')}
              <span className={chip}>{requests.length}</span>
            </h3>
            <ul className="space-y-3">
              {requests.length === 0 && <li className="text-fg/50 text-sm">{t('team.requests.none')}</li>}
              {requests.map((p) => {
                const body = (
                  <>
                    <span className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium" dir="auto">
                        {p.name}
                      </span>
                      <span className="text-fg/60 text-xs">{date(p.created)}</span>
                    </span>
                    <span className="text-fg/65 block text-sm">
                      {p.client ?? t('team.projects.noClient')}
                    </span>
                    {p.blurb && (
                      <span className="text-fg/75 mt-1 line-clamp-2 block text-sm" dir="auto">
                        {p.blurb}
                      </span>
                    )}
                    {isAdmin && (
                      <span className="mt-2 block text-xs font-medium">{t('team.requests.review')} →</span>
                    )}
                  </>
                )
                return (
                  <li key={p.id}>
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
          </div>

          {isAdmin && (
            <div className="min-w-0">
              <h3 className="text-fg/70 mb-2 flex items-center justify-between text-sm font-medium">
                {t('team.requests.enquiries')}
                <span className={chip}>{leads.length}</span>
              </h3>
              <ul className="max-h-[28rem] space-y-3 overflow-y-auto">
                {leads.length === 0 && <li className="text-fg/50 text-sm">{t('team.requests.none')}</li>}
                {leads.map((lead) => {
                  const href = contactHref(lead.contact)
                  return (
                    <li key={lead.id} className="vz-glass-soft p-4 text-sm">
                      <p className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-medium">{lead.name}</span>
                        <span className="text-fg/60 text-xs">{date(lead.created)}</span>
                      </p>
                      <p className="text-fg/70" dir="auto">
                        {href ? (
                          <a href={href} className="underline underline-offset-4">
                            {lead.contact}
                          </a>
                        ) : (
                          lead.contact
                        )}
                      </p>
                      <p className="text-fg/80 mt-2 whitespace-pre-wrap" dir="auto">
                        {lead.details}
                      </p>
                      <form action={deleteLead} className="mt-2">
                        <input type="hidden" name="leadId" value={lead.id} />
                        <SubmitButton
                          confirm={t('home.leads.confirm')}
                          className="text-fg/60 hover:text-vz-danger rounded-md px-2 py-1 text-xs transition"
                        >
                          {t('home.leads.remove')}
                        </SubmitButton>
                      </form>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Task board */}
      <section className="vz-glass mb-6 p-6" aria-labelledby="tasks-title">
        <h2 id="tasks-title" className="mb-4 text-xl font-medium">
          {t('team.tasks.title')}
        </h2>
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr_1fr_17rem]">
          {TASK_STATUSES.map((column) => {
            const items = tasks.filter((task) => task.status === column)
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
              <select name="assigneeId" defaultValue={user.id} className={glassField}>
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

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        {/* Every client project */}
        <section className="vz-glass p-6" aria-labelledby="projects-title">
          <h2 id="projects-title" className="mb-4 text-xl font-medium">
            {t('team.projects.title')}
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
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

        {/* The team */}
        <section className="vz-glass self-start p-6" aria-labelledby="team-title">
          <h2 id="team-title" className="mb-4 text-xl font-medium">
            {t('team.members.title')}
          </h2>
          <ul className="space-y-2">
            {team.map((p) => (
              <li key={p.id} className="vz-glass-soft flex items-center gap-3 p-3">
                <span
                  aria-hidden="true"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#2e5bff,#8b5cf6)] text-sm font-semibold text-white"
                >
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {p.name}
                    {p.id === user.id && <span className="text-fg/60"> · {t('team.members.you')}</span>}
                  </span>
                  <span className="text-fg/60 block text-xs">{t(`team.role.${p.role}`)}</span>
                </span>
                {isAdmin && p.role === 'team' && (
                  <form action={setTeamRole}>
                    <input type="hidden" name="userId" value={p.id} />
                    <input type="hidden" name="role" value="client" />
                    <SubmitButton
                      confirm={t('team.members.confirm', { name: p.name })}
                      className="text-fg/60 hover:text-vz-danger rounded-md px-2 py-1 text-xs transition"
                    >
                      {t('team.members.remove')}
                    </SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>

          {isAdmin && (
            <form action={setTeamRole} className="mt-5 space-y-3">
              <input type="hidden" name="role" value="team" />
              <label className="block text-sm">
                {t('team.members.add')}
                <select name="userId" required defaultValue="" className={glassField}>
                  <option value="" disabled>
                    {t('team.members.pick')}
                  </option>
                  {clients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.email})
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-fg/60 text-xs">{t('team.members.hint')}</p>
              <SubmitButton className={`${btn.primary} w-full`}>{t('team.members.submit')}</SubmitButton>
            </form>
          )}

          {isAdmin && (
            <form action={makeAdmin} className="border-fg/10 mt-5 space-y-3 border-t pt-5">
              <label className="block text-sm">
                {t('team.admin.add')}
                <select name="userId" required defaultValue="" className={glassField}>
                  <option value="" disabled>
                    {t('team.members.pick')}
                  </option>
                  {people
                    .filter((p) => p.role !== 'admin')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.email})
                      </option>
                    ))}
                </select>
              </label>
              <p className="text-fg/60 text-xs">{t('team.admin.hint')}</p>
              <SubmitButton confirm={t('team.admin.confirm')} className={`${btn.ghost} w-full`}>
                {t('team.admin.submit')}
              </SubmitButton>
            </form>
          )}
        </section>
      </div>
    </Wrap>
  )
}
