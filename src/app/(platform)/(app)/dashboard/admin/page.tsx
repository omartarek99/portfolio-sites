import type { Metadata } from 'next'
import { ShieldCheck } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { btn, localePath } from '@/components/marketing/site'
import { DashboardTitle } from '@/components/portal/DashboardNav'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { currentUser } from '@/lib/portal/auth'
import { db } from '@/lib/portal/db'
import { makeAdmin, setTeamRole } from '@/lib/portal/team'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('portal'))('team.nav.admin'), robots: { index: false } }
}

type Person = {
  id: string
  name: string
  email: string
  role: 'admin' | 'team' | 'client'
  created: Date
  projects: number
  open: number
}

const glassField =
  'vz-glass-field mt-1 block w-full px-3 py-2 text-base outline-none transition focus:border-fg/40'
const chip = 'rounded-full border border-fg/15 px-2.5 py-0.5 text-xs'

function Avatar({ name, admin }: { name: string; admin?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="relative grid size-10 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#2e5bff,#8b5cf6)] text-sm font-semibold text-white"
    >
      {name.slice(0, 1).toUpperCase()}
      {admin && (
        <ShieldCheck className="bg-vz-bg text-fg absolute -end-1 -bottom-1 size-4 rounded-full p-0.5" />
      )}
    </span>
  )
}

/** The admin's page: who runs the site, who is on the team, and every customer account. */
export default async function AdminPage() {
  const [t, locale, user] = await Promise.all([getTranslations('portal'), getLocale(), currentUser()])
  if (!user) redirect(localePath(locale, '/login'))
  if (user.role !== 'admin') notFound()
  const sql = await db()
  const people = (await sql`
    select u.id, u.name, u.email, u.role, u.created,
      (select count(*)::int from projects p where p.client_id = u.id) as projects,
      (select count(*)::int from tasks k where k.assignee_id = u.id and k.status <> 'done') as open
    from users u
    order by case u.role when 'admin' then 0 when 'team' then 1 else 2 end, u.name`) as Person[]

  const admins = people.filter((p) => p.role === 'admin')
  const team = people.filter((p) => p.role === 'team')
  const clients = people.filter((p) => p.role === 'client')
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })

  return (
    <div>
      <DashboardTitle title={t('team.admin.title')} subtitle={t('team.admin.intro')} />

      <ul className="mb-6 grid grid-cols-3 gap-4">
        {[
          { label: t('team.admin.admins'), value: admins.length },
          { label: t('team.admin.members'), value: team.length },
          { label: t('team.admin.customers'), value: clients.length },
        ].map((s) => (
          <li key={s.label} className="vz-glass p-5">
            <span className="block text-3xl font-semibold tabular-nums">{s.value}</span>
            <span className="text-fg/65 mt-1 block text-sm">{s.label}</span>
          </li>
        ))}
      </ul>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Admins and team */}
        <section className="vz-glass self-start p-6" aria-labelledby="team-title">
          <h2 id="team-title" className="mb-4 text-xl font-medium">
            {t('team.members.title')}
          </h2>
          <ul className="space-y-2">
            {[...admins, ...team].map((p) => (
              <li key={p.id} className="vz-glass-soft flex items-center gap-3 p-3">
                <Avatar name={p.name} admin={p.role === 'admin'} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {p.name}
                    {p.id === user.id && <span className="text-fg/60"> · {t('team.members.you')}</span>}
                  </span>
                  <span className="text-fg/60 block truncate text-xs">
                    {t(`team.role.${p.role}`)} · {p.email}
                  </span>
                </span>
                <span className={chip}>{t('team.admin.open', { count: p.open })}</span>
                {p.role === 'team' && (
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

          <form action={setTeamRole} className="border-fg/10 mt-5 space-y-3 border-t pt-5">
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

          <form action={makeAdmin} className="border-fg/10 mt-5 space-y-3 border-t pt-5">
            <label className="block text-sm">
              {t('team.admin.add')}
              <select name="userId" required defaultValue="" className={glassField}>
                <option value="" disabled>
                  {t('team.members.pick')}
                </option>
                {[...team, ...clients].map((p) => (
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
        </section>

        {/* Customers */}
        <section className="vz-glass self-start p-6" aria-labelledby="customers-title">
          <h2 id="customers-title" className="mb-4 flex items-center justify-between text-xl font-medium">
            {t('team.admin.customers')}
            <span className={chip}>{clients.length}</span>
          </h2>
          {clients.length === 0 && <p className="text-fg/60 text-sm">{t('team.admin.noCustomers')}</p>}
          <ul className="max-h-[40rem] space-y-2 overflow-y-auto">
            {clients.map((p) => (
              <li key={p.id} className="vz-glass-soft flex items-center gap-3 p-3">
                <Avatar name={p.name} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.name}</span>
                  <a href={`mailto:${p.email}`} className="text-fg/60 block truncate text-xs hover:underline">
                    {p.email}
                  </a>
                </span>
                <span className="text-fg/60 shrink-0 text-end text-xs">
                  {t('team.admin.projects', { count: p.projects })}
                  <span className="block">{day.format(p.created)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
