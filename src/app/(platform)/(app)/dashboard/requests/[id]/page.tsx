import type { Metadata } from 'next'
import { ArrowUpRight, Check, LockKeyhole, Mail, X } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { btn, localePath, WhatsAppIcon } from '@/components/marketing/site'
import { DashboardTitle, statusTone } from '@/components/portal/DashboardNav'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { postMessage, reviewRequest } from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'
import { db } from '@/lib/portal/db'
import { REQUEST_STATUSES, splitLinks, whatsappHref, type RequestStatus } from '@/lib/portal/request'
import { addNote, deleteNote, updateRequest } from '@/lib/portal/requests'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('portal'))('team.requests.title'), robots: { index: false } }
}

type Project = {
  id: string
  name: string
  blurb: string
  status: RequestStatus
  progress: number
  created: Date
  client_id: string | null
  client: string | null
  email: string | null
  phone: string | null
  joined: Date | null
}
type Note = { id: string; body: string; author: string | null; created: Date }
type Message = {
  id: string
  body: string
  event: string | null
  author: string
  role: string
  created: Date
}

const chip = 'rounded-full border border-fg/15 px-2.5 py-0.5 text-xs'
const glassField =
  'vz-glass-field mt-1 block w-full px-3 py-2 text-base outline-none transition focus:border-fg/40'

/** One customer request: who sent it, what they asked for, its status and progress, and the team's private notes. */
export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, t, locale, user] = await Promise.all([
    params,
    getTranslations('portal'),
    getLocale(),
    currentUser(),
  ])
  if (!user) redirect(localePath(locale, '/login'))
  if (user.role !== 'admin') notFound()
  const sql = await db()
  const [project] = (await sql`
    select p.id, p.name, p.blurb, p.status, p.progress, p.created, p.client_id,
      u.name as client, coalesce(p.email, u.email) as email, p.phone, u.created as joined
    from projects p left join users u on u.id = p.client_id where p.id = ${id}`) as Project[]
  if (!project) notFound()

  const [[brief], notes, [counts], messages] = (await Promise.all([
    // What the customer wrote with the request: the first message they posted on it.
    sql`select body from messages where project_id = ${id} and author_id = ${project.client_id} and event is null order by created limit 1`,
    sql`select n.id, n.body, u.name as author, n.created from notes n left join users u on u.id = n.author_id
        where n.project_id = ${id} order by n.created desc`,
    sql`select (select count(*)::int from projects where client_id = ${project.client_id}) as projects,
        (select count(*) filter (where status = 'done')::int from milestones where project_id = ${id}) as done,
        (select count(*)::int from milestones where project_id = ${id}) as total`,
    // The whole conversation with the customer, newest first (shown bottom-up).
    sql`select m.id, m.body, m.event, u.name as author, u.role, m.created
        from messages m join users u on u.id = m.author_id
        where m.project_id = ${id} order by m.created desc limit 200`,
  ])) as [{ body: string }[], Note[], { projects: number; done: number; total: number }[], Message[]]

  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <div>
      <DashboardTitle title={t('team.requests.title')} subtitle={t('team.requests.intro')} />

      <a href={localePath(locale, '/dashboard/requests')} className="text-fg/65 hover:text-fg text-sm">
        ← {t('team.requests.back')}
      </a>
      <div className="mt-3 mb-6 flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-semibold tracking-tight md:text-3xl" dir="auto">
          {project.name}
        </h2>
        <span className={`${chip} ${statusTone[project.status]}`}>
          {t(`team.requests.status.${project.status}`)}
        </span>
      </div>

      {/* Answer the request here: accepting starts the project, declining can be undone by accepting later. */}
      {project.status !== 'active' && (
        <div className="vz-glass mb-6 flex flex-wrap items-center justify-between gap-4 border-amber-500/40 p-5">
          <span>
            <span className="block font-medium">{t(`request.status.${project.status}`)}</span>
            <span className="text-fg/70 block text-sm">{t('request.note.admin')}</span>
          </span>
          <form action={reviewRequest} className="flex flex-wrap gap-2">
            <input type="hidden" name="projectId" value={project.id} />
            <SubmitButton name="decision" value="active" className={btn.primary}>
              <Check className="size-4" aria-hidden="true" />
              {t('request.accept')}
            </SubmitButton>
            {project.status === 'requested' && (
              <SubmitButton name="decision" value="declined" className={btn.ghost}>
                <X className="size-4" aria-hidden="true" />
                {t('request.decline')}
              </SubmitButton>
            )}
          </form>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          {/* The request */}
          <section className="vz-glass p-6" aria-labelledby="request-title">
            <h3 id="request-title" className="mb-3 text-lg font-medium">
              {t('team.requests.request')}
            </h3>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-fg/60">{t('team.requests.sent')}</dt>
                <dd>{when.format(project.created)}</dd>
              </div>
              <div>
                <dt className="text-fg/60">{t('team.requests.brief')}</dt>
                <dd dir="auto">{project.blurb || '—'}</dd>
              </div>
            </dl>
            {brief?.body && (
              <p className="vz-glass-soft mt-4 p-4 text-sm whitespace-pre-wrap" dir="auto">
                {splitLinks(brief.body).map((part, i) =>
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
            )}
          </section>

          {/* Status and progress */}
          <section className="vz-glass p-6" aria-labelledby="progress-title">
            <h3 id="progress-title" className="mb-4 text-lg font-medium">
              {t('team.requests.progressTitle')}
            </h3>
            <div className="mb-5 flex items-center gap-3">
              <span className="bg-fg/10 block h-2.5 flex-1 overflow-hidden rounded-full">
                <span
                  className="block h-full bg-[linear-gradient(90deg,#2e5bff,#8b5cf6)] transition-all"
                  style={{ width: `${project.progress}%` }}
                />
              </span>
              <span className="text-lg font-semibold tabular-nums">{project.progress}%</span>
            </div>
            <form action={updateRequest} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <input type="hidden" name="projectId" value={project.id} />
              <label className="block text-sm">
                {t('team.requests.statusLabel')}
                <select name="status" defaultValue={project.status} className={glassField}>
                  {REQUEST_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t(`team.requests.status.${s}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                {t('team.requests.progress')}
                <select name="progress" defaultValue={String(project.progress)} className={glassField}>
                  {Array.from({ length: 11 }, (_, i) => i * 10)
                    .concat(project.progress % 10 ? [project.progress] : [])
                    .sort((a, b) => a - b)
                    .map((value) => (
                      <option key={value} value={value}>
                        {value}%
                      </option>
                    ))}
                </select>
              </label>
              <SubmitButton className={btn.primary}>{t('team.requests.save')}</SubmitButton>
            </form>
            <p className="text-fg/65 mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                {counts.total > 0
                  ? t('home.progress', { done: counts.done, total: counts.total })
                  : t('team.requests.noMilestones')}
              </span>
              <a
                href={localePath(locale, `/portal/${project.id}`)}
                className="inline-flex items-center gap-1 underline underline-offset-4"
              >
                {t('team.requests.board')}
                <ArrowUpRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
              </a>
            </p>
          </section>

          {/* Private notes */}
          <section className="vz-glass p-6" aria-labelledby="notes-title">
            <h3 id="notes-title" className="flex items-center gap-2 text-lg font-medium">
              <LockKeyhole className="size-4" aria-hidden="true" />
              {t('team.requests.notes')}
            </h3>
            <p className="text-fg/60 mt-1 mb-4 text-sm">{t('team.requests.notesHint')}</p>
            <form action={addNote} className="space-y-3">
              <input type="hidden" name="projectId" value={project.id} />
              <label className="sr-only" htmlFor="note-body">
                {t('team.requests.notePlaceholder')}
              </label>
              <textarea
                id="note-body"
                name="body"
                required
                rows={3}
                maxLength={2000}
                placeholder={t('team.requests.notePlaceholder')}
                className={glassField}
                dir="auto"
              />
              <SubmitButton className={btn.primary}>{t('team.requests.addNote')}</SubmitButton>
            </form>
            <ul className="mt-5 space-y-3">
              {notes.length === 0 && <li className="text-fg/60 text-sm">{t('team.requests.noNotes')}</li>}
              {notes.map((note) => (
                <li key={note.id} className="vz-glass-soft p-4 text-sm">
                  <div className="text-fg/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      {note.author ?? '—'} · {when.format(note.created)}
                    </span>
                    <form action={deleteNote}>
                      <input type="hidden" name="noteId" value={note.id} />
                      <SubmitButton
                        confirm={t('team.requests.noteConfirm')}
                        className="hover:text-vz-danger rounded-md px-2 py-1 transition"
                      >
                        {t('team.requests.noteDelete')}
                      </SubmitButton>
                    </form>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap" dir="auto">
                    {note.body}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* The customer */}
        <aside className="vz-glass self-start p-6" aria-labelledby="customer-title">
          <h3 id="customer-title" className="mb-4 text-lg font-medium">
            {t('team.requests.customer')}
          </h3>
          {project.client ? (
            <>
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-12 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#2e5bff,#8b5cf6)] text-lg font-semibold text-white"
                >
                  {project.client.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{project.client}</span>
                  <span className="text-fg/65 block truncate text-sm">{project.email}</span>
                </span>
              </div>
              <dl className="mt-5 space-y-3 text-sm">
                {project.phone && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-fg/60">{t('team.requests.phone')}</dt>
                    <dd dir="ltr" className="tabular-nums">
                      <a href={`tel:${project.phone}`} className="underline underline-offset-4">
                        {project.phone}
                      </a>
                    </dd>
                  </div>
                )}
                {project.joined && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-fg/60">{t('team.requests.joined')}</dt>
                    <dd>{day.format(project.joined)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <dt className="text-fg/60">{t('team.requests.projectsCount')}</dt>
                  <dd className="tabular-nums">{counts.projects}</dd>
                </div>
              </dl>
              {/* Reach the customer outside the site: their email app or a WhatsApp chat. */}
              <div className="mt-5 grid gap-2">
                {project.email && (
                  <a
                    href={`mailto:${project.email}?subject=${encodeURIComponent(project.name)}`}
                    className={`${btn.ghost} w-full`}
                  >
                    <Mail className="size-4" aria-hidden="true" />
                    {t('team.requests.email')}
                  </a>
                )}
                {project.phone && (
                  <a
                    href={whatsappHref(project.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${btn.primary} w-full`}
                  >
                    <WhatsAppIcon className="size-4" />
                    {t('team.requests.whatsapp')}
                  </a>
                )}
              </div>
            </>
          ) : (
            <p className="text-fg/60 text-sm">{t('team.projects.noClient')}</p>
          )}
        </aside>
      </div>

      {/* The conversation with the customer, the same thread they see in their project. */}
      <section className="vz-glass mt-6 p-6" aria-labelledby="chat-title">
        <h3 id="chat-title" className="mb-4 flex items-center justify-between gap-2 text-lg font-medium">
          {t('team.requests.chat')}
          <a
            href={localePath(locale, `/portal/${project.id}`)}
            className="text-fg/65 hover:text-fg inline-flex items-center gap-1 text-sm font-normal underline underline-offset-4"
          >
            {t('team.requests.board')}
            <ArrowUpRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
          </a>
        </h3>
        {/* Newest first in the DOM with column-reverse, so it opens scrolled to the latest message. */}
        <ul
          aria-live="polite"
          className="vz-glass-soft flex max-h-[32rem] flex-col-reverse gap-3 overflow-y-auto p-4"
        >
          {messages.length === 0 && <li className="text-fg/60 text-sm">{t('project.noMessages')}</li>}
          {messages.map((m) => {
            if (m.event === 'received')
              return (
                <li key={m.id} className="flex max-w-[85%] flex-col items-end self-end">
                  <p className="text-fg/60 mb-1 text-xs">
                    {t('project.team')} · {t('project.automatic')} · {when.format(m.created)}
                  </p>
                  <p className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm">
                    {t('project.received')}
                  </p>
                </li>
              )
            if (m.event)
              return (
                <li key={m.id} className="text-fg/60 mx-auto text-center text-xs">
                  {t(`project.event.${m.event}`)} · {when.format(m.created)}
                </li>
              )
            const ours = m.role !== 'client'
            return (
              <li
                key={m.id}
                className={`flex max-w-[85%] flex-col ${ours ? 'items-end self-end' : 'items-start self-start'}`}
              >
                <p className="text-fg/60 mb-1 text-xs">
                  {m.author} · {when.format(m.created)}
                </p>
                <p
                  className={`rounded-2xl px-4 py-2 text-sm whitespace-pre-wrap ${ours ? 'bg-fg text-vz-bg' : 'bg-fg/[0.07]'}`}
                  dir="auto"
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
            )
          })}
        </ul>
        <form action={postMessage} className="mt-3 flex items-end gap-2">
          <input type="hidden" name="projectId" value={project.id} />
          <label className="sr-only" htmlFor="chat-body">
            {t('project.write')}
          </label>
          <textarea
            id="chat-body"
            name="body"
            required
            rows={2}
            maxLength={2000}
            placeholder={t('project.write')}
            className={`${glassField} !mt-0 flex-1 resize-y`}
            dir="auto"
          />
          <SubmitButton className={btn.primary}>{t('team.messages.send')}</SubmitButton>
        </form>
      </section>
    </div>
  )
}
