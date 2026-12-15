import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { categoryFonts } from '@/components/marketing/category-fonts'
import { btn, localePath, SectionHead, Wrap } from '@/components/marketing/site'
import type { BriefLabels, RequestLabels } from '@/components/portal/RequestForm'
import { ServiceRequests, type ServiceCardLabels } from '@/components/portal/ServiceRequests'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { logout } from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'
import { db, isStaff } from '@/lib/portal/db'
import { SERVICES } from '@/lib/portal/request'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('portal'))('home.title'), robots: { index: false } }
}

type Row = {
  id: string
  name: string
  blurb: string
  status: 'requested' | 'active' | 'declined'
  done: number
  total: number
}

/** The customers' portal: request a service, then follow your projects. Staff work from /dashboard. */
export default async function PortalPage() {
  const [t, locale, user] = await Promise.all([getTranslations('portal'), getLocale(), currentUser()])
  if (!user) redirect(localePath(locale, '/login'))
  if (isStaff(user)) redirect(localePath(locale, '/dashboard'))
  const sql = await db()
  // Read together: each query is its own round trip to the database.
  const [projects, marketing] = (await Promise.all([
    sql`
      select p.id, p.name, p.blurb, p.status,
        count(m.id) filter (where m.status = 'done')::int as done, count(m.id)::int as total
      from projects p left join milestones m on m.project_id = p.id
      where p.client_id = ${user.id}
      group by p.id order by p.status = 'requested' desc, p.created desc`,
    getTranslations('marketing'),
  ])) as [Row[], Awaited<ReturnType<typeof getTranslations<'marketing'>>>]

  return (
    <Wrap>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">
            {t('client.welcome', { name: user.name })}
          </h1>
          <p className="text-fg/65 mt-1 text-sm">{t('client.intro')}</p>
        </div>
        <form action={logout}>
          <SubmitButton className={btn.ghost}>{t('home.logout')}</SubmitButton>
        </form>
      </div>

      <section className={`mt-6 mb-20 ${categoryFonts}`} aria-label={t('client.services.title')}>
        {/* Styled like Recent work on the Services page. */}
        <SectionHead display title={t('client.services.title')} subtitle={t('client.services.subtitle')} />
        <ServiceRequests
          services={SERVICES}
          labels={t.raw('client.services') as ServiceCardLabels}
          form={t.raw('request.form') as RequestLabels}
          brief={marketing.raw('enquiry.form') as BriefLabels}
          uploads={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
        />
      </section>

      <h2 className="mb-4 text-2xl font-semibold tracking-tight">{t('client.projects')}</h2>
      <ul className="grid content-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.length === 0 && <li className="text-fg/65">{t('home.empty')}</li>}
        {projects.map((p) => (
          <li key={p.id}>
            <a
              href={localePath(locale, `/portal/${p.id}`)}
              className="border-fg/10 hover:border-fg/25 block rounded-2xl border p-5 transition"
            >
              <span className="block text-lg font-medium">{p.name}</span>
              {p.blurb && <span className="text-fg/70 mt-2 block text-sm">{p.blurb}</span>}
              {p.status === 'active' ? (
                <>
                  <span className="bg-fg/10 mt-4 block h-1.5 overflow-hidden rounded-full">
                    <span
                      className="bg-fg block h-full"
                      style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }}
                    />
                  </span>
                  <span className="text-fg/65 mt-2 block text-xs">
                    {t('home.progress', { done: p.done, total: p.total })}
                  </span>
                </>
              ) : (
                <span className="border-fg/15 mt-4 inline-block rounded-full border px-3 py-1 text-xs font-medium">
                  {t(`request.status.${p.status}`)}
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </Wrap>
  )
}
