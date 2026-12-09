import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { btn, localePath, Wrap } from '@/components/marketing/site'
import { ClientSelect } from '@/components/portal/ClientSelect'
import { field } from '@/components/portal/ui'
import { createProject, logout } from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'
import { db } from '@/lib/portal/db'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('portal'))('home.title'), robots: { index: false } }
}

type Row = { id: string; name: string; blurb: string; client: string | null; done: number; total: number }

export default async function PortalPage() {
  const [t, locale, user] = await Promise.all([getTranslations('portal'), getLocale(), currentUser()])
  if (!user) redirect(localePath(locale, '/login'))
  const isAdmin = user.role === 'admin'
  const sql = await db()
  const projects = (await sql`
    select p.id, p.name, p.blurb, u.name as client,
      count(m.id) filter (where m.status = 'done')::int as done, count(m.id)::int as total
    from projects p left join users u on u.id = p.client_id left join milestones m on m.project_id = p.id
    where ${isAdmin} or p.client_id = ${user.id}
    group by p.id, u.name order by p.created desc`) as Row[]

  return (
    <Wrap>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{t('home.title')}</h1>
          <p className="text-fg/65 mt-1 text-sm">{t('home.hello', { name: user.name })}</p>
        </div>
        <form action={logout}>
          <button className={btn.ghost}>{t('home.logout')}</button>
        </form>
      </div>

      <div className={isAdmin ? 'grid gap-10 lg:grid-cols-[1fr_20rem]' : ''}>
        <ul className="grid content-start gap-4 sm:grid-cols-2">
          {projects.length === 0 && (
            <li className="text-fg/65">{t(isAdmin ? 'home.emptyAdmin' : 'home.empty')}</li>
          )}
          {projects.map((p) => (
            <li key={p.id}>
              <a
                href={localePath(locale, `/portal/${p.id}`)}
                className="border-fg/10 hover:border-fg/25 block rounded-2xl border p-5 transition"
              >
                <span className="block text-lg font-medium">{p.name}</span>
                {p.client && isAdmin && <span className="text-fg/65 block text-sm">{p.client}</span>}
                {p.blurb && <span className="text-fg/70 mt-2 block text-sm">{p.blurb}</span>}
                <span className="bg-fg/10 mt-4 block h-1.5 overflow-hidden rounded-full">
                  <span
                    className="bg-fg block h-full"
                    style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }}
                  />
                </span>
                <span className="text-fg/65 mt-2 block text-xs">
                  {t('home.progress', { done: p.done, total: p.total })}
                </span>
              </a>
            </li>
          ))}
        </ul>

        {isAdmin && (
          <form action={createProject} className="border-fg/10 space-y-3 self-start rounded-2xl border p-5">
            <h2 className="font-medium">{t('home.new.title')}</h2>
            <input
              name="name"
              required
              maxLength={100}
              placeholder={t('home.new.name')}
              aria-label={t('home.new.name')}
              className={field}
            />
            <textarea
              name="blurb"
              maxLength={400}
              rows={2}
              placeholder={t('home.new.blurb')}
              aria-label={t('home.new.blurb')}
              className={field}
            />
            <ClientSelect className={field} />
            <button className={`${btn.primary} w-full`}>{t('home.new.create')}</button>
          </form>
        )}
      </div>
    </Wrap>
  )
}
