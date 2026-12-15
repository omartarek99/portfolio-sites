import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { btn, localePath, Wrap } from '@/components/marketing/site'
import { ClientSelect } from '@/components/portal/ClientSelect'
import type { BriefLabels, RequestLabels } from '@/components/portal/RequestForm'
import { ServiceRequests, type ServiceCardLabels } from '@/components/portal/ServiceRequests'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { field } from '@/components/portal/ui'
import { createProject, deleteLead, logout } from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'
import { db, isStaff } from '@/lib/portal/db'
import { contactHref, SERVICES } from '@/lib/portal/request'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('portal'))('home.title'), robots: { index: false } }
}

type Row = {
  id: string
  name: string
  blurb: string
  status: 'requested' | 'active' | 'declined'
  client: string | null
  done: number
  total: number
}

type Lead = { id: string; name: string; contact: string; details: string; created: Date }

export default async function PortalPage() {
  const [t, locale, user] = await Promise.all([getTranslations('portal'), getLocale(), currentUser()])
  if (!user) redirect(localePath(locale, '/login'))
  const isAdmin = user.role === 'admin'
  const sql = await db()
  // Read together: each query is its own round trip to the database.
  const [projects, leads, marketing] = (await Promise.all([
    sql`
      select p.id, p.name, p.blurb, p.status, u.name as client,
        count(m.id) filter (where m.status = 'done')::int as done, count(m.id)::int as total
      from projects p left join users u on u.id = p.client_id left join milestones m on m.project_id = p.id
      where ${isAdmin} or p.client_id = ${user.id}
      group by p.id, u.name order by p.status = 'requested' desc, p.created desc`,
    isAdmin ? sql`select id, name, contact, details, created from leads order by created desc limit 50` : [],
    isAdmin ? null : getTranslations('marketing'),
  ])) as [Row[], Lead[], Awaited<ReturnType<typeof getTranslations<'marketing'>>> | null]

  return (
    <Wrap>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">
            {isAdmin ? t('home.title') : t('client.welcome', { name: user.name })}
          </h1>
          <p className="text-fg/65 mt-1 text-sm">
            {isAdmin ? t('home.hello', { name: user.name }) : t('client.intro')}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {isStaff(user) && (
            <a href={localePath(locale, '/dashboard')} className={btn.primary}>
              {t('team.open')}
            </a>
          )}
          <form action={logout}>
            <SubmitButton className={btn.ghost}>{t('home.logout')}</SubmitButton>
          </form>
        </div>
      </div>

      {leads.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-3 font-medium">{t('home.leads.title')}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {leads.map((lead) => (
              <li key={lead.id} className="border-fg/10 rounded-2xl border p-5 text-sm">
                <p className="font-medium">{lead.name}</p>
                <p className="text-fg/65" dir="auto">
                  {contactHref(lead.contact) ? (
                    <a href={contactHref(lead.contact)!} className="underline underline-offset-4">
                      {lead.contact}
                    </a>
                  ) : (
                    lead.contact
                  )}{' '}
                  · {new Date(lead.created).toLocaleDateString(locale)}
                </p>
                <p className="mt-2 whitespace-pre-wrap" dir="auto">
                  {lead.details}
                </p>
                <form action={deleteLead} className="mt-3">
                  <input type="hidden" name="leadId" value={lead.id} />
                  <SubmitButton className={btn.ghost} confirm={t('home.leads.confirm')}>
                    {t('home.leads.remove')}
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!isAdmin && (
        <section className="mb-14" aria-labelledby="services-title">
          <h2 id="services-title" className="text-2xl font-semibold tracking-tight">
            {t('client.services.title')}
          </h2>
          <p className="text-fg/65 mt-1 mb-6 text-sm">{t('client.services.subtitle')}</p>
          <ServiceRequests
            services={SERVICES}
            labels={t.raw('client.services') as ServiceCardLabels}
            form={t.raw('request.form') as RequestLabels}
            brief={marketing!.raw('enquiry.form') as BriefLabels}
            uploads={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
          />
        </section>
      )}

      {!isAdmin && <h2 className="mb-4 text-2xl font-semibold tracking-tight">{t('client.projects')}</h2>}
      <div className={isAdmin ? 'grid gap-10 lg:grid-cols-[1fr_20rem]' : ''}>
        <ul className={`grid content-start gap-4 sm:grid-cols-2 ${isAdmin ? '' : 'lg:grid-cols-3'}`}>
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
            <SubmitButton className={`${btn.primary} w-full`}>{t('home.new.create')}</SubmitButton>
          </form>
        )}
      </div>
    </Wrap>
  )
}
