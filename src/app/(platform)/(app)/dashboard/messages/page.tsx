import type { Metadata } from 'next'
import { ArrowUpRight, Mail } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { btn, localePath, WhatsAppIcon } from '@/components/marketing/site'
import { AutoRefresh } from '@/components/portal/AutoRefresh'
import { DashboardTitle } from '@/components/portal/DashboardNav'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { deleteLead, postMessage } from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'
import { db } from '@/lib/portal/db'
import { contactHref, splitLinks, whatsappHref } from '@/lib/portal/request'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('portal'))('team.messages.title'), robots: { index: false } }
}

type Conversation = {
  id: string
  name: string
  client: string | null
  email: string | null
  phone: string | null
  body: string
  author: string
  created: Date
  /** The last word was the customer's: nobody on the team has answered yet. */
  waiting: boolean
  total: number
}

type Lead = { id: string; name: string; contact: string; details: string; created: Date }

const glassField =
  'vz-glass-field block w-full px-3 py-2 text-base outline-none transition focus:border-fg/40'
const chip = 'rounded-full border border-fg/15 px-2.5 py-0.5 text-xs'

/** Every project conversation, latest message first; the ones waiting for the team's answer on top. */
export default async function MessagesPage() {
  const [t, locale, user] = await Promise.all([getTranslations('portal'), getLocale(), currentUser()])
  if (!user) redirect(localePath(locale, '/login'))
  if (user.role !== 'admin') notFound()
  const sql = await db()
  const leads =
    (await sql`select id, name, contact, details, created from leads order by created desc limit 50`) as Lead[]
  const conversations = (await sql`
    with last as (
      select distinct on (m.project_id) m.project_id, m.body, m.created, u.name as author, u.role
      from messages m join users u on u.id = m.author_id
      where m.event is null
      order by m.project_id, m.created desc
    )
    select p.id, p.name, c.name as client, coalesce(p.email, c.email) as email, p.phone,
      l.body, l.author, l.created, l.role = 'client' as waiting,
      (select count(*)::int from messages x where x.project_id = p.id and x.event is null) as total
    from last l join projects p on p.id = l.project_id left join users c on c.id = p.client_id
    order by waiting desc, l.created desc
    limit 100`) as Conversation[]

  const waiting = conversations.filter((c) => c.waiting).length
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const date = (value: Date) =>
    new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div>
      <AutoRefresh seconds={20} />
      <DashboardTitle
        title={t('team.messages.title')}
        subtitle={waiting ? t('team.messages.waiting', { count: waiting }) : t('team.messages.allAnswered')}
      />

      {conversations.length === 0 && (
        <p className="vz-glass text-fg/60 p-6 text-sm">{t('team.messages.none')}</p>
      )}
      <ul className="grid gap-4 xl:grid-cols-2">
        {conversations.map((c) => (
          <li key={c.id} className={`vz-glass flex flex-col p-5 ${c.waiting ? 'border-amber-500/40' : ''}`}>
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#2e5bff,#8b5cf6)] font-semibold text-white"
              >
                {(c.client ?? c.name).slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium">{c.client ?? t('team.projects.noClient')}</span>
                  {c.waiting ? (
                    <span className={`${chip} border-amber-500/40 text-amber-600 dark:text-amber-400`}>
                      {t('team.messages.needsReply')}
                    </span>
                  ) : (
                    <span className={`${chip} text-fg/60`}>{t('team.messages.answered')}</span>
                  )}
                </span>
                <span className="text-fg/65 block truncate text-sm" dir="auto">
                  {c.name} · {t('team.messages.count', { count: c.total })}
                </span>
              </span>
            </div>

            <div className="vz-glass-soft mt-4 p-4 text-sm">
              <p className="text-fg/60 mb-1 text-xs">
                {c.author} · {when.format(c.created)}
              </p>
              <p className="line-clamp-4 whitespace-pre-wrap" dir="auto">
                {splitLinks(c.body).map((part, i) => (i % 2 ? `📎 ${part.split('/').pop()}` : part))}
              </p>
            </div>

            <form action={postMessage} className="mt-3 flex items-end gap-2">
              <input type="hidden" name="projectId" value={c.id} />
              <label className="sr-only" htmlFor={`reply-${c.id}`}>
                {t('team.messages.reply')}
              </label>
              <textarea
                id={`reply-${c.id}`}
                name="body"
                required
                rows={1}
                maxLength={2000}
                placeholder={t('team.messages.reply')}
                className={`${glassField} min-h-10 flex-1 resize-y`}
                dir="auto"
              />
              <SubmitButton className={btn.primary}>{t('team.messages.send')}</SubmitButton>
            </form>

            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <a
                href={localePath(locale, `/portal/${c.id}`)}
                className="hover:border-fg/35 border-fg/15 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 transition"
              >
                {t('team.messages.open')}
                <ArrowUpRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
              </a>
              {c.email && (
                <a
                  href={`mailto:${c.email}?subject=${encodeURIComponent(c.name)}`}
                  className="hover:border-fg/35 border-fg/15 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 transition"
                >
                  <Mail className="size-3.5" aria-hidden="true" />
                  {t('team.requests.email')}
                </a>
              )}
              {c.phone && (
                <a
                  href={whatsappHref(c.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:border-fg/35 border-fg/15 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 transition"
                >
                  <WhatsAppIcon className="size-3.5" />
                  {t('team.requests.whatsapp')}
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>

      {/* Enquiries from the public form: visitors without an account. */}
      <section className="vz-glass mt-6 p-6" aria-labelledby="enquiries-title">
        <h2 id="enquiries-title" className="mb-4 flex items-center justify-between text-xl font-medium">
          {t('team.requests.enquiries')}
          <span className={chip}>{leads.length}</span>
        </h2>
        {leads.length === 0 && <p className="text-fg/60 text-sm">{t('team.requests.none')}</p>}
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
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
  )
}
