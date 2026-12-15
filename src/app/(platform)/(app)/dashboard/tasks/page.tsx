import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { btn, localePath } from '@/components/marketing/site'
import { AutoRefresh } from '@/components/portal/AutoRefresh'
import { DashboardTitle } from '@/components/portal/DashboardNav'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { currentUser } from '@/lib/portal/auth'
import { db, isStaff, TASK_STATUSES, type TaskStatus } from '@/lib/portal/db'
import { addTask, deleteTask, moveTask } from '@/lib/portal/team'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('portal'))('team.nav.tasks'), robots: { index: false } }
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
type Person = { id: string; name: string }

const glassField =
  'vz-glass-field mt-1 block w-full px-3 py-2 text-base outline-none transition focus:border-fg/40'
const chip = 'rounded-full border border-fg/15 px-2.5 py-0.5 text-xs'

/** Task management: the team's board, for everyone or one person (?who=<id>), and a form for new tasks. */
export default async function TasksPage({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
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
  const [tasks, projects, team] = (await Promise.all([
    sql`
      select t.id, t.title, t.detail, t.status, t.due, coalesce(t.due < current_date, false) as overdue,
        t.assignee_id, a.name as assignee, p.name as project, t.created_by
      from tasks t left join users a on a.id = t.assignee_id left join projects p on p.id = t.project_id
      order by t.due is null, t.due, t.created desc`,
    sql`select id, name from projects order by created desc`,
    sql`select id, name from users where role in ('admin', 'team') order by role <> 'admin', name`,
  ])) as [Task[], Person[], Person[]]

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
  const late = board.filter((task) => task.status !== 'done' && task.overdue).length
  const stats = [
    { label: t('team.tasks.status.todo'), value: board.filter((task) => task.status === 'todo').length },
    { label: t('team.tasks.status.doing'), value: board.filter((task) => task.status === 'doing').length },
    { label: t('team.tasks.status.done'), value: board.filter((task) => task.status === 'done').length },
    { label: t('team.analytics.kpi.overdue'), value: late, alert: late > 0 },
  ]
  const date = (value: Date) => new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'short' })

  return (
    <div>
      <AutoRefresh seconds={15} />
      <DashboardTitle title={t('team.nav.tasks')} subtitle={t('team.tasks.intro')} />

      <ul className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label} className="vz-glass h-full p-5">
            <span className={`block text-3xl font-semibold tabular-nums ${s.alert ? 'text-vz-danger' : ''}`}>
              {s.value}
            </span>
            <span className="text-fg/65 mt-1 block text-sm">{s.label}</span>
          </li>
        ))}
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
                  href={localePath(locale, p.id ? `/dashboard/tasks?who=${p.id}` : '/dashboard/tasks')}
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
    </div>
  )
}
