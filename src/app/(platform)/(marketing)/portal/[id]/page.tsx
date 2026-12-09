import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { btn, localePath, Wrap } from '@/components/marketing/site'
import { ClientSelect } from '@/components/portal/ClientSelect'
import { field } from '@/components/portal/ui'
import { addMilestone, assignClient, postMessage, setStatus } from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'
import { db, STATUSES } from '@/lib/portal/db'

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
    select id, name, blurb, client_id from projects where id = ${id} and (${isAdmin} or client_id = ${user.id})`) as {
    id: string
    name: string
    blurb: string
    client_id: string | null
  }[]
  if (!project) notFound()
  const [milestones, messages] = (await Promise.all([
    sql`select id, title, detail, status, due::text as due from milestones where project_id = ${id} order by created`,
    sql`select m.id, m.body, u.name as author, u.role, ms.title as milestone, m.created
        from messages m join users u on u.id = m.author_id left join milestones ms on ms.id = m.milestone_id
        where m.project_id = ${id} order by m.created desc limit 100`,
  ])) as [Milestone[], Message[]]
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <Wrap>
      <a href={localePath(locale, '/portal')} className="text-fg/65 hover:text-fg text-sm">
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
          <button className={btn.ghost + ' !px-3 !py-1.5'}>{t('project.assign')}</button>
        </form>
      )}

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
                    {m.due && <p className="text-fg/60 mt-2 text-xs">{t('project.due', { date: m.due })}</p>}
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
                            <button className={btn.ghost + ' !px-3 !py-1'}>{t('project.move')}</button>
                          </>
                        ) : (
                          <>
                            <button name="status" value="done" className={btn.primary + ' !px-3 !py-1'}>
                              {t('project.approve')}
                            </button>
                            <button name="status" value="doing" className={btn.ghost + ' !px-3 !py-1'}>
                              {t('project.changes')}
                            </button>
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
          <button className={btn.primary}>{t('project.add.submit')}</button>
        </form>
      )}

      <h2 className="mt-14 mb-4 text-xl font-semibold">{t('project.chat')}</h2>
      <form action={postMessage} className="border-fg/10 mb-6 space-y-3 rounded-2xl border p-4">
        <input type="hidden" name="projectId" value={id} />
        <textarea
          name="body"
          required
          maxLength={2000}
          rows={3}
          placeholder={t('project.write')}
          aria-label={t('project.write')}
          className={field + ' !mt-0'}
        />
        <div className="flex flex-wrap gap-3">
          <select
            name="milestoneId"
            aria-label={t('project.about')}
            className={field + ' !mt-0 !w-auto flex-1'}
          >
            <option value="">{t('project.general')}</option>
            {milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
          <button className={btn.primary}>{t('project.send')}</button>
        </div>
      </form>
      <ul className="space-y-4">
        {messages.length === 0 && <li className="text-fg/65 text-sm">{t('project.noMessages')}</li>}
        {messages.map((m) => (
          <li key={m.id} className="border-fg/10 rounded-2xl border p-4">
            <p className="text-fg/65 flex flex-wrap items-baseline gap-x-2 text-xs">
              <span className="text-fg text-sm font-medium">{m.author}</span>
              {m.role === 'admin' && (
                <span className="bg-fg/10 rounded px-1.5 py-0.5">{t('project.team')}</span>
              )}
              {m.milestone && <span>· {m.milestone}</span>}
              <span>· {when.format(m.created)}</span>
            </p>
            <p className="mt-2 whitespace-pre-wrap">{m.body}</p>
          </li>
        ))}
      </ul>
    </Wrap>
  )
}
