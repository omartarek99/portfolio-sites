import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { btn, localePath, Wrap } from '@/components/marketing/site'
import { AutoRefresh } from '@/components/portal/AutoRefresh'
import { AddInfo } from '@/components/portal/AddInfo'
import { ClientSelect } from '@/components/portal/ClientSelect'
import { statusTone } from '@/components/portal/DashboardNav'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { field } from '@/components/portal/ui'
import {
  addMilestone,
  assignClient,
  postMessage,
  reviewRequest,
  setStatus,
  updateContact,
} from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'
import { db, STATUSES, isStaff } from '@/lib/portal/db'
import { splitLinks } from '@/lib/portal/request'

export const metadata: Metadata = { robots: { index: false } }

type Milestone = {
  id: string
  title: string
  detail: string
  status: (typeof STATUSES)[number]
  due: string | null
}
type Message = {
  id: string
  body: string
  author: string
  role: string
  author_id: string
  /** A milestone moving, or 'received': the automatic answer to a new request. */
  event: Milestone['status'] | 'received' | null
  milestone: string | null
  created: Date
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, t, locale, user] = await Promise.all([
    params,
    getTranslations('portal'),
    getLocale(),
    currentUser(),
  ])
  if (!user) redirect(localePath(locale, '/login'))
  const isAdmin = user.role === 'admin'
  const sql = await db()
  const [project] = (await sql`
    select id, name, blurb, client_id, status, progress, phone, email, created from projects
    where id = ${id} and (${isAdmin} or client_id = ${user.id})`) as {
    id: string
    name: string
    blurb: string
    client_id: string | null
    status: 'requested' | 'active' | 'declined'
    progress: number
    phone: string | null
    email: string | null
    created: Date
  }[]
  if (!project) notFound()
  const [milestones, messages] = (await Promise.all([
    sql`select id, title, detail, status, due::text as due from milestones where project_id = ${id} order by created`,
    sql`select m.id, m.body, m.event, m.author_id, u.name as author, u.role, ms.title as milestone, m.created
        from messages m join users u on u.id = m.author_id left join milestones ms on ms.id = m.milestone_id
        where m.project_id = ${id} order by m.created desc limit 100`,
  ])) as [Milestone[], Message[]]
  const brief = await getTranslations('marketing.enquiry.form')
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const done = milestones.filter((m) => m.status === 'done').length
  // Milestones measure progress once there are any; before that, the percentage the admin sets.
  const percent = milestones.length ? Math.round((done / milestones.length) * 100) : project.progress
  // What the customer wrote with the request: their first message on it.
  const first = [...messages].reverse().find((m) => !m.event && m.author_id === project.client_id)
  const progress = (body: string) => {
    const [d, total] = body.split('/')
    return t('project.eventProgress', { done: d, total })
  }
  const glassField =
    'vz-glass-field mt-1 block w-full px-3 py-2 text-base outline-none transition focus:border-fg/40'
  const links = (body: string) =>
    splitLinks(body).map((part, i) =>
      i % 2 ? (
        <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all underline">
          {part.split('/').pop()}
        </a>
      ) : (
        part
      ),
    )

  return (
    <Wrap>
      <AutoRefresh />
      <a
        href={localePath(locale, isStaff(user) ? '/dashboard' : '/portal')}
        className="text-fg/65 hover:text-fg text-sm"
      >
        ← {t('project.back')}
      </a>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl" dir="auto">
          {project.name}
        </h1>
        <span className={`rounded-full border px-2.5 py-0.5 text-xs ${statusTone[project.status]}`}>
          {t(`team.requests.status.${project.status}`)}
        </span>
      </div>

      {project.status !== 'active' && (
        <div className="vz-glass mt-6 flex flex-wrap items-center justify-between gap-4 p-5">
          <span>
            <span className="block font-medium">{t(`request.status.${project.status}`)}</span>
            <span className="text-fg/70 block text-sm">
              {t(`request.note.${isAdmin ? 'admin' : project.status}`)}
            </span>
          </span>
          {isAdmin && (
            <form action={reviewRequest} className="flex flex-wrap gap-2">
              <input type="hidden" name="projectId" value={id} />
              <SubmitButton name="decision" value="active" className={btn.primary}>
                {t('request.accept')}
              </SubmitButton>
              {project.status === 'requested' && (
                <SubmitButton name="decision" value="declined" className={btn.ghost}>
                  {t('request.decline')}
                </SubmitButton>
              )}
            </form>
          )}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          {/* The request */}
          <section className="vz-glass p-6" aria-labelledby="request-title">
            <h2 id="request-title" className="mb-3 text-lg font-medium">
              {t('project.details.title')}
            </h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-fg/60">{t('project.details.sent')}</dt>
                <dd>{when.format(project.created)}</dd>
              </div>
              <div>
                <dt className="text-fg/60">{t('project.details.brief')}</dt>
                <dd dir="auto">{project.blurb || '—'}</dd>
              </div>
            </dl>
            {first && (
              <p className="vz-glass-soft mt-4 p-4 text-sm whitespace-pre-wrap" dir="auto">
                {links(first.body)}
              </p>
            )}
          </section>

          {/* Progress */}
          <section className="vz-glass p-6" aria-labelledby="progress-title">
            <h2 id="progress-title" className="mb-4 text-lg font-medium">
              {t('project.details.progress')}
            </h2>
            <div className="flex items-center gap-3">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-labelledby="progress-title"
                className="bg-fg/10 h-2.5 flex-1 overflow-hidden rounded-full"
              >
                <div
                  className="h-full rounded-full bg-[linear-gradient(90deg,#2e5bff,#8b5cf6)] transition-all"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <span className="text-lg font-semibold tabular-nums">{percent}%</span>
            </div>
            <p className="text-fg/65 mt-3 text-sm">
              {milestones.length > 0
                ? t('project.progress', { done, total: milestones.length })
                : t('project.details.noMilestones')}
            </p>
          </section>

          {project.status === 'active' && (
            <section className="vz-glass p-6" aria-labelledby="milestones-title">
              <h2 id="milestones-title" className="mb-4 text-lg font-medium">
                {t('project.milestones')}
              </h2>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {STATUSES.map((status) => (
                  <section
                    key={status}
                    aria-label={t(`project.status.${status}`)}
                    className="vz-glass-soft p-3"
                  >
                    <h3 className="text-fg/70 mb-3 px-1 text-sm font-medium">
                      {t(`project.status.${status}`)} · {milestones.filter((m) => m.status === status).length}
                    </h3>
                    <ul className="space-y-3">
                      {milestones
                        .filter((m) => m.status === status)
                        .map((m) => (
                          <li key={m.id} className="vz-glass p-3 text-sm">
                            <p className="font-medium">{m.title}</p>
                            {m.detail && <p className="text-fg/70 mt-1">{m.detail}</p>}
                            {m.due && (
                              <p className="text-fg/60 mt-2 text-xs">
                                {t('project.due', { date: day.format(new Date(m.due)) })}
                              </p>
                            )}
                            {(isAdmin || status === 'review') && (
                              <form action={setStatus} className="mt-3 flex flex-wrap gap-2">
                                <input type="hidden" name="milestoneId" value={m.id} />
                                {isAdmin ? (
                                  <>
                                    <select
                                      name="status"
                                      defaultValue={status}
                                      aria-label={t('project.move')}
                                      className="border-fg/15 min-w-0 flex-1 rounded-lg border bg-transparent px-2 py-1"
                                    >
                                      {STATUSES.map((s) => (
                                        <option key={s} value={s}>
                                          {t(`project.status.${s}`)}
                                        </option>
                                      ))}
                                    </select>
                                    <SubmitButton className={btn.ghost + ' !px-3 !py-1'}>
                                      {t('project.move')}
                                    </SubmitButton>
                                  </>
                                ) : (
                                  <>
                                    <SubmitButton
                                      name="status"
                                      value="done"
                                      className={btn.primary + ' !px-3 !py-1'}
                                    >
                                      {t('project.approve')}
                                    </SubmitButton>
                                    <SubmitButton
                                      name="status"
                                      value="doing"
                                      className={btn.ghost + ' !px-3 !py-1'}
                                    >
                                      {t('project.changes')}
                                    </SubmitButton>
                                  </>
                                )}
                              </form>
                            )}
                          </li>
                        ))}
                    </ul>
                  </section>
                ))}
              </div>
              {milestones.length === 0 && <p className="text-fg/65 mt-4 text-sm">{t('project.none')}</p>}

              {isAdmin && (
                <form
                  action={addMilestone}
                  className="vz-glass-soft mt-6 grid gap-3 p-4 md:grid-cols-[1fr_2fr_auto_auto]"
                >
                  <input type="hidden" name="projectId" value={id} />
                  <input
                    name="title"
                    required
                    maxLength={120}
                    placeholder={t('project.add.title')}
                    aria-label={t('project.add.title')}
                    className={field + ' !mt-0'}
                  />
                  <input
                    name="detail"
                    maxLength={600}
                    placeholder={t('project.add.detail')}
                    aria-label={t('project.add.detail')}
                    className={field + ' !mt-0'}
                  />
                  <input
                    name="due"
                    type="date"
                    aria-label={t('project.add.due')}
                    className={field + ' !mt-0'}
                  />
                  <SubmitButton className={btn.primary}>{t('project.add.submit')}</SubmitButton>
                </form>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-6">
          {/* How to reach the customer about this project */}
          <section className="vz-glass p-6" aria-labelledby="contact-title">
            <h2 id="contact-title" className="mb-1 text-lg font-medium">
              {t('project.contact.title')}
            </h2>
            <p className="text-fg/60 mb-4 text-sm">{t('project.contact.hint')}</p>
            <form action={updateContact} className="space-y-3">
              <input type="hidden" name="projectId" value={id} />
              <label className="block text-sm">
                {t('request.form.phone')}
                <input
                  name="phone"
                  type="tel"
                  required
                  maxLength={30}
                  dir="ltr"
                  pattern="[+0-9 ().\-]{7,30}"
                  placeholder={t('request.form.phoneHint')}
                  defaultValue={project.phone ?? ''}
                  className={glassField}
                />
              </label>
              <label className="block text-sm">
                {t('request.form.email')}
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={120}
                  dir="ltr"
                  defaultValue={project.email ?? (project.client_id === user.id ? user.email : '')}
                  className={glassField}
                />
              </label>
              <SubmitButton className={`${btn.ghost} w-full`}>{t('project.contact.save')}</SubmitButton>
            </form>
          </section>

          {/* More information for the team: text and files */}
          <section className="vz-glass p-6" aria-labelledby="more-title">
            <h2 id="more-title" className="mb-1 text-lg font-medium">
              {t('project.more.title')}
            </h2>
            <p className="text-fg/60 mb-4 text-sm">{t('project.more.hint')}</p>
            <AddInfo
              projectId={id}
              uploads={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
              labels={{
                placeholder: t('project.more.placeholder'),
                files: brief('files'),
                filesHint: brief('filesHint'),
                filesLimit: brief('filesLimit'),
                uploadError: brief('uploadError'),
                submit: t('project.more.submit'),
                sending: t('project.more.sending'),
                sent: t('project.more.sent'),
              }}
            />
          </section>

          {isAdmin && (
            <section className="vz-glass p-6" aria-labelledby="assign-title">
              <h2 id="assign-title" className="mb-3 text-lg font-medium">
                {t('project.client')}
              </h2>
              <form action={assignClient} className="space-y-3">
                <input type="hidden" name="projectId" value={id} />
                <ClientSelect current={project.client_id} className={glassField} />
                <SubmitButton className={`${btn.ghost} w-full`}>{t('project.assign')}</SubmitButton>
              </form>
            </section>
          )}
        </aside>
      </div>

      <section className="vz-glass mt-6 overflow-hidden" aria-labelledby="chat-title">
        <h2 id="chat-title" className="px-6 pt-6 text-lg font-medium">
          {t('project.chat')}
        </h2>

        {/* Newest first in the DOM with column-reverse, so the list opens scrolled to the latest message. */}
        <ul aria-live="polite" className="flex max-h-[32rem] flex-col-reverse gap-3 overflow-y-auto p-4">
          {messages.length === 0 && <li className="text-fg/65 text-sm">{t('project.noMessages')}</li>}
          {messages.map((m) =>
            m.event === 'received' ? (
              <li key={m.id} className="flex max-w-[85%] flex-col items-start self-start">
                <p className="text-fg/60 mb-1 flex flex-wrap gap-x-1.5 text-xs">
                  <span className="text-fg/80 font-medium">{t('project.team')}</span>
                  <span>· {t('project.automatic')}</span>
                  <span>· {when.format(m.created)}</span>
                </p>
                <p className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2">
                  {t('project.received')}
                </p>
              </li>
            ) : m.event ? (
              <li
                key={m.id}
                className={`mx-auto max-w-sm rounded-xl border px-4 py-2 text-center text-sm ${m.event === 'done' ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-fg/10 bg-fg/[0.04]'}`}
              >
                <p className="font-medium">
                  {m.event === 'done' ? '✓ ' : ''}
                  {t(`project.event.${m.event}`)}
                  {m.milestone && <>: {m.milestone}</>}
                </p>
                <p className="text-fg/65 mt-0.5 text-xs">
                  {progress(m.body)} · {when.format(m.created)}
                </p>
              </li>
            ) : (
              <li
                key={m.id}
                className={`flex max-w-[85%] flex-col ${m.author_id === user.id ? 'items-end self-end' : 'items-start self-start'}`}
              >
                <p className="text-fg/60 mb-1 flex flex-wrap gap-x-1.5 text-xs">
                  <span className="text-fg/80 font-medium">
                    {m.author_id === user.id ? t('project.you') : m.author}
                  </span>
                  {m.role === 'admin' && m.author_id !== user.id && <span>· {t('project.team')}</span>}
                  {m.milestone && <span>· {m.milestone}</span>}
                  <span>· {when.format(m.created)}</span>
                </p>
                <p
                  className={`rounded-2xl px-4 py-2 whitespace-pre-wrap ${m.author_id === user.id ? 'bg-fg text-vz-bg' : 'bg-fg/[0.07]'}`}
                >
                  {splitLinks(m.body).map((part, i) =>
                    i % 2 ? (
                      <a
                        key={i}
                        href={part}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all underline"
                      >
                        {part.split('/').pop()}
                      </a>
                    ) : (
                      part
                    ),
                  )}
                </p>
              </li>
            ),
          )}
        </ul>
        <form action={postMessage} className="border-fg/10 flex flex-wrap items-end gap-2 border-t p-3">
          <input type="hidden" name="projectId" value={id} />
          <textarea
            name="body"
            required
            maxLength={2000}
            rows={2}
            placeholder={t('project.write')}
            aria-label={t('project.write')}
            className={field + ' !mt-0 min-w-0 flex-[1_1_16rem]'}
          />
          <select name="milestoneId" aria-label={t('project.about')} className={field + ' !mt-0 !w-auto'}>
            <option value="">{t('project.general')}</option>
            {milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
          <SubmitButton className={btn.primary}>{t('project.send')}</SubmitButton>
        </form>
      </section>
    </Wrap>
  )
}
