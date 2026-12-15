import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { btn, localePath, Wrap } from '@/components/marketing/site'
import { AutoRefresh } from '@/components/portal/AutoRefresh'
import { ClientSelect } from '@/components/portal/ClientSelect'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { field } from '@/components/portal/ui'
import { addMilestone, assignClient, postMessage, reviewRequest, setStatus } from '@/lib/portal/actions'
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
    select id, name, blurb, client_id, status from projects where id = ${id} and (${isAdmin} or client_id = ${user.id})`) as {
    id: string
    name: string
    blurb: string
    client_id: string | null
    status: 'requested' | 'active' | 'declined'
  }[]
  if (!project) notFound()
  const [milestones, messages] = (await Promise.all([
    sql`select id, title, detail, status, due::text as due from milestones where project_id = ${id} order by created`,
    sql`select m.id, m.body, m.event, m.author_id, u.name as author, u.role, ms.title as milestone, m.created
        from messages m join users u on u.id = m.author_id left join milestones ms on ms.id = m.milestone_id
        where m.project_id = ${id} order by m.created desc limit 100`,
  ])) as [Milestone[], Message[]]
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const done = milestones.filter((m) => m.status === 'done').length
  const progress = (body: string) => {
    const [d, total] = body.split('/')
    return t('project.eventProgress', { done: d, total })
  }

  return (
    <Wrap>
      <a
        href={localePath(locale, isStaff(user) ? '/dashboard' : '/portal')}
        className="text-fg/65 hover:text-fg text-sm"
      >
        ← {t('project.back')}
      </a>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">{project.name}</h1>
      {project.blurb && <p className="text-fg/70 mt-2 max-w-2xl">{project.blurb}</p>}
      {isAdmin && (
        <form action={assignClient} className="mt-4 flex flex-wrap items-center gap-2">
          <input type="hidden" name="projectId" value={id} />
          <ClientSelect
            current={project.client_id}
            className="border-fg/15 rounded-lg border bg-transparent px-2 py-1.5 text-sm"
          />
          <SubmitButton className={btn.ghost + ' !px-3 !py-1.5'}>{t('project.assign')}</SubmitButton>
        </form>
      )}

      {project.status !== 'active' && (
        <div className="border-fg/10 bg-fg/[0.04] mt-6 max-w-2xl rounded-2xl border p-4">
          <p className="font-medium">{t(`request.status.${project.status}`)}</p>
          <p className="text-fg/70 mt-1 text-sm">{t(`request.note.${isAdmin ? 'admin' : project.status}`)}</p>
          {isAdmin && (
            <form action={reviewRequest} className="mt-3 flex flex-wrap gap-2">
              <input type="hidden" name="projectId" value={id} />
              <SubmitButton name="decision" value="active" className={btn.primary + ' !px-3 !py-1.5'}>
                {t('request.accept')}
              </SubmitButton>
              {project.status === 'requested' && (
                <SubmitButton name="decision" value="declined" className={btn.ghost + ' !px-3 !py-1.5'}>
                  {t('request.decline')}
                </SubmitButton>
              )}
            </form>
          )}
        </div>
      )}

      <AutoRefresh />
      {milestones.length > 0 && (
        <div className="mt-8 max-w-xl">
          <p className="text-fg/70 text-sm">{t('project.progress', { done, total: milestones.length })}</p>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={milestones.length}
            aria-valuenow={done}
            className="bg-fg/10 mt-2 h-2 overflow-hidden rounded-full"
          >
            <div
              className="bg-vz-accent h-full rounded-full"
              style={{ width: `${(done / milestones.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      {project.status === 'active' && (
        <>
          <h2 className="mt-12 mb-4 text-xl font-semibold">{t('project.milestones')}</h2>
          <div className="grid gap-4 md:grid-cols-4">
            {STATUSES.map((status) => (
              <section
                key={status}
                aria-label={t(`project.status.${status}`)}
                className="bg-fg/[0.03] rounded-2xl p-3"
              >
                <h3 className="text-fg/70 mb-3 px-1 text-sm font-medium">
                  {t(`project.status.${status}`)} · {milestones.filter((m) => m.status === status).length}
                </h3>
                <ul className="space-y-3">
                  {milestones
                    .filter((m) => m.status === status)
                    .map((m) => (
                      <li key={m.id} className="border-fg/10 bg-vz-bg rounded-xl border p-3 text-sm">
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
              className="border-fg/10 mt-6 grid gap-3 rounded-2xl border p-4 md:grid-cols-[1fr_2fr_auto_auto]"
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
              <input name="due" type="date" aria-label={t('project.add.due')} className={field + ' !mt-0'} />
              <SubmitButton className={btn.primary}>{t('project.add.submit')}</SubmitButton>
            </form>
          )}
        </>
      )}

      <h2 className="mt-14 mb-4 text-xl font-semibold">{t('project.chat')}</h2>
      <div className="border-fg/10 max-w-3xl overflow-hidden rounded-2xl border">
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
      </div>
    </Wrap>
  )
}
