import type { Metadata } from 'next'
import { ChevronRight, MessageSquareLock } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { localePath } from '@/components/marketing/site'
import { AutoRefresh } from '@/components/portal/AutoRefresh'
import { DashboardTitle, statusTone } from '@/components/portal/DashboardNav'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { deleteLead } from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'
import { db } from '@/lib/portal/db'
import { contactHref, REQUEST_STATUSES, type RequestStatus } from '@/lib/portal/request'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('portal'))('team.requests.title'), robots: { index: false } }
}

type Request = {
  id: string
  name: string
  blurb: string
  status: RequestStatus
  progress: number
  created: Date
  client: string | null
  email: string | null
  phone: string | null
  notes: number
}
type Lead = { id: string; name: string; contact: string; details: string; created: Date }

const chip = 'rounded-full border border-fg/15 px-2.5 py-0.5 text-xs'
const statusDot: Record<RequestStatus, string> = {
  requested: 'bg-amber-500',
  active: 'bg-emerald-500',
  declined: 'bg-fg/40',
}

/** Every customer request in one list, newest waiting ones first; each opens with the customer's details. */
export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const [t, locale, user, { show }] = await Promise.all([
    getTranslations('portal'),
    getLocale(),
    currentUser(),
    searchParams,
  ])
  if (!user) redirect(localePath(locale, '/login'))
  if (user.role !== 'admin') notFound()
  const filter = REQUEST_STATUSES.find((s) => s === show) ?? null
  const sql = await db()
  const [requests, leads] = (await Promise.all([
    sql`
      select p.id, p.name, p.blurb, p.status, p.progress, p.created, u.name as client,
        coalesce(p.email, u.email) as email, p.phone,
        (select count(*)::int from notes n where n.project_id = p.id) as notes
      from projects p left join users u on u.id = p.client_id
      order by p.status = 'requested' desc, p.created desc`,
    sql`select id, name, contact, details, created from leads order by created desc limit 50`,
  ])) as [Request[], Lead[]]

  const count = (status: RequestStatus | null) =>
    status ? requests.filter((r) => r.status === status).length : requests.length
  const shown = filter ? requests.filter((r) => r.status === filter) : requests
  const date = (value: Date) =>
    new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div>
      <AutoRefresh seconds={30} />
      <DashboardTitle title={t('team.requests.title')} subtitle={t('team.requests.intro')} />

      {/* One card per status, like the overview's figures; each one filters the list. */}
      <ul className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label={t('team.requests.filter')}>
        {([...REQUEST_STATUSES, null] as const).map((status) => {
          const current = status === filter
          return (
            <li key={status ?? 'all'}>
              <a
                href={localePath(
                  locale,
                  status ? `/dashboard/requests?show=${status}` : '/dashboard/requests',
                )}
                aria-current={current ? 'page' : undefined}
                className={`vz-glass block h-full p-5 transition ${current ? 'border-fg/50 ring-fg/20 ring-2' : 'hover:border-fg/25'}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="block text-3xl font-semibold tabular-nums">{count(status)}</span>
                  {status && (
                    <span aria-hidden="true" className={`size-2.5 rounded-full ${statusDot[status]}`} />
                  )}
                </span>
                <span className="text-fg/65 mt-1 block text-sm">
                  {status ? t(`team.requests.status.${status}`) : t('team.requests.all')}
                </span>
              </a>
            </li>
          )
        })}
      </ul>

      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <section className="vz-glass min-w-0 p-6" aria-labelledby="requests-list">
          <h2 id="requests-list" className="sr-only">
            {t('team.requests.projects')}
          </h2>

          {shown.length === 0 && <p className="text-fg/60 text-sm">{t('team.requests.none')}</p>}
          <ul className="space-y-3">
            {shown.map((r) => (
              <li key={r.id}>
                <a
                  href={localePath(locale, `/dashboard/requests/${r.id}`)}
                  className="vz-glass-soft hover:border-fg/30 group flex items-center gap-4 p-4 transition"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-11 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#2e5bff,#8b5cf6)] font-semibold text-white"
                  >
                    {(r.client ?? r.name).slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium" dir="auto">
                        {r.name}
                      </span>
                      <span className={`${chip} ${statusTone[r.status]}`}>
                        {t(`team.requests.status.${r.status}`)}
                      </span>
                      {r.notes > 0 && (
                        <span className={`${chip} inline-flex items-center gap-1`}>
                          <MessageSquareLock className="size-3" aria-hidden="true" />
                          {r.notes}
                        </span>
                      )}
                    </span>
                    <span className="text-fg/65 mt-0.5 block truncate text-sm">
                      {r.client ?? t('team.projects.noClient')}
                      {r.phone && <span dir="ltr"> · {r.phone}</span>}
                      {r.email && ` · ${r.email}`} · {date(r.created)}
                    </span>
                    <span className="text-fg/70 mt-1 block truncate text-sm" dir="auto">
                      {r.blurb}
                    </span>
                    {r.status === 'active' && (
                      <span className="mt-2 flex items-center gap-2">
                        <span className="bg-fg/10 block h-1.5 flex-1 overflow-hidden rounded-full">
                          <span
                            className="block h-full bg-[linear-gradient(90deg,#2e5bff,#8b5cf6)]"
                            style={{ width: `${r.progress}%` }}
                          />
                        </span>
                        <span className="text-fg/65 text-xs tabular-nums">{r.progress}%</span>
                      </span>
                    )}
                  </span>
                  <ChevronRight
                    className="text-fg/40 group-hover:text-fg size-5 shrink-0 transition rtl:-scale-x-100"
                    aria-hidden="true"
                  />
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* Enquiries from the public form: visitors without an account. */}
        <section className="vz-glass self-start p-6" aria-labelledby="enquiries-title">
          <h2 id="enquiries-title" className="mb-4 flex items-center justify-between text-xl font-medium">
            {t('team.requests.enquiries')}
            <span className={chip}>{leads.length}</span>
          </h2>
          {leads.length === 0 && <p className="text-fg/60 text-sm">{t('team.requests.none')}</p>}
          <ul className="max-h-[40rem] space-y-3 overflow-y-auto">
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
        </section>
      </div>
    </div>
  )
}
