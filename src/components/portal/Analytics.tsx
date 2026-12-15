import { getLocale, getTranslations } from 'next-intl/server'

export type AnalyticsData = {
  kpis: {
    customers: number
    customersNew: number
    projects: number
    projectsNew: number
    leads: number
    leadsNew: number
    acceptance: number | null
    progress: number | null
    overdue: number
    messages: number
  }
  /** The last six months, oldest first. `month` is YYYY-MM. */
  months: { month: string; projects: number; leads: number }[]
  status: { requested: number; active: number; declined: number }
  services: { key: string; label: string; count: number }[]
  workload: { name: string; open: number; done: number }[]
}

const bar = 'rounded-[4px] transition-opacity hover:opacity-80'

/** The admin's figures: everything is counted live from the site's own tables. */
export async function Analytics({ data }: { data: AnalyticsData }) {
  const [t, locale] = await Promise.all([getTranslations('portal.team.analytics'), getLocale()])
  const { kpis } = data
  const pct = (value: number | null) => (value === null ? '—' : `${Math.round(value)}%`)
  const tiles = [
    { label: t('kpi.customers'), value: kpis.customers, note: t('thisMonth', { count: kpis.customersNew }) },
    { label: t('kpi.projects'), value: kpis.projects, note: t('thisMonth', { count: kpis.projectsNew }) },
    { label: t('kpi.enquiries'), value: kpis.leads, note: t('thisMonth', { count: kpis.leadsNew }) },
    { label: t('kpi.acceptance'), value: pct(kpis.acceptance), note: t('kpi.acceptanceNote') },
    { label: t('kpi.progress'), value: pct(kpis.progress), note: t('kpi.progressNote') },
    {
      label: t('kpi.overdue'),
      value: kpis.overdue,
      note: t('kpi.messages', { count: kpis.messages }),
      alert: kpis.overdue > 0,
    },
  ]

  const monthMax = Math.max(1, ...data.months.flatMap((m) => [m.projects, m.leads]))
  const monthName = (month: string) =>
    new Date(`${month}-01T00:00:00`).toLocaleDateString(locale, { month: 'short' })

  const statuses = [
    { key: 'active', label: t('status.active'), count: data.status.active, color: 'var(--viz-1)' },
    { key: 'requested', label: t('status.requested'), count: data.status.requested, color: 'var(--viz-2)' },
    { key: 'declined', label: t('status.declined'), count: data.status.declined, color: 'var(--viz-3)' },
  ]
  const statusTotal = statuses.reduce((sum, s) => sum + s.count, 0)
  const serviceMax = Math.max(1, ...data.services.map((s) => s.count))
  const workMax = Math.max(1, ...data.workload.map((w) => w.open))

  return (
    <section className="vz-viz mb-6" aria-labelledby="analytics-title">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <h2 id="analytics-title" className="text-xl font-medium">
          {t('title')}
        </h2>
        <p className="text-fg/60 text-sm">{t('subtitle')}</p>
      </div>

      {/* Headline figures */}
      <ul className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map((tile) => (
          <li key={tile.label} className="vz-glass p-5">
            <span className="text-fg/65 block text-sm">{tile.label}</span>
            <span
              className={`mt-1 block text-3xl font-semibold tabular-nums ${tile.alert ? 'text-vz-danger' : ''}`}
            >
              {tile.value}
            </span>
            <span className="text-fg/55 mt-1 block text-xs">{tile.note}</span>
          </li>
        ))}
      </ul>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Activity over the last six months */}
        <figure className="vz-glass p-6">
          <figcaption className="mb-1 font-medium">{t('activity.title')}</figcaption>
          <ul className="text-fg/70 mb-4 flex flex-wrap gap-4 text-xs">
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-sm bg-[var(--viz-1)]" />
              {t('activity.requests')}
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-sm bg-[var(--viz-2)]" />
              {t('activity.enquiries')}
            </li>
          </ul>
          <div className="border-fg/15 flex h-44 items-end gap-3 border-b" role="list">
            {data.months.map((m) => (
              <div
                key={m.month}
                role="listitem"
                className="flex h-full flex-1 items-end justify-center gap-0.5"
              >
                {[
                  { value: m.projects, color: 'var(--viz-1)', label: t('activity.requests') },
                  { value: m.leads, color: 'var(--viz-2)', label: t('activity.enquiries') },
                ].map((series) => (
                  <div key={series.label} className="flex h-full w-full max-w-5 flex-col justify-end">
                    <span className="text-fg/70 mb-1 text-center text-[11px] tabular-nums">
                      {series.value > 0 ? series.value : ''}
                    </span>
                    <span
                      title={`${monthName(m.month)} · ${series.label}: ${series.value}`}
                      className={`${bar} block rounded-b-none`}
                      style={{
                        height: series.value ? `${(series.value / monthMax) * 100}%` : '2px',
                        background: series.value
                          ? series.color
                          : 'color-mix(in oklab, currentColor 15%, transparent)',
                      }}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="text-fg/60 mt-2 flex gap-3 text-xs">
            {data.months.map((m) => (
              <span key={m.month} className="flex-1 text-center">
                {monthName(m.month)}
              </span>
            ))}
          </div>
        </figure>

        {/* Projects by status */}
        <figure className="vz-glass p-6">
          <figcaption className="mb-4 font-medium">{t('status.title')}</figcaption>
          {statusTotal === 0 ? (
            <p className="text-fg/60 text-sm">{t('empty')}</p>
          ) : (
            <>
              <div className="flex h-4 gap-[2px] overflow-hidden rounded-[4px]">
                {statuses
                  .filter((s) => s.count > 0)
                  .map((s) => (
                    <span
                      key={s.key}
                      title={`${s.label}: ${s.count}`}
                      className="block h-full"
                      style={{ width: `${(s.count / statusTotal) * 100}%`, background: s.color }}
                    />
                  ))}
              </div>
              <ul className="mt-5 space-y-3">
                {statuses.map((s) => (
                  <li key={s.key} className="flex items-center gap-3 text-sm">
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-sm"
                      style={{ background: s.color }}
                    />
                    <span className="flex-1">{s.label}</span>
                    <span className="font-medium tabular-nums">{s.count}</span>
                    <span className="text-fg/55 w-12 text-end tabular-nums">
                      {Math.round((s.count / statusTotal) * 100)}%
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </figure>

        {/* Requests by service */}
        <figure className="vz-glass p-6">
          <figcaption className="mb-4 font-medium">{t('services.title')}</figcaption>
          <ul className="space-y-3">
            {data.services.map((s) => (
              <li
                key={s.key}
                className="grid grid-cols-[minmax(0,10rem)_1fr_2rem] items-center gap-3 text-sm"
              >
                <span className="truncate">{s.label}</span>
                <span className="bg-fg/5 block h-2.5 overflow-hidden rounded-[4px]">
                  <span
                    title={`${s.label}: ${s.count}`}
                    className={`${bar} block h-full bg-[var(--viz-1)]`}
                    style={{ width: `${(s.count / serviceMax) * 100}%` }}
                  />
                </span>
                <span className="text-end font-medium tabular-nums">{s.count}</span>
              </li>
            ))}
          </ul>
        </figure>

        {/* Team workload */}
        <figure className="vz-glass p-6">
          <figcaption className="mb-4 font-medium">{t('workload.title')}</figcaption>
          {data.workload.length === 0 ? (
            <p className="text-fg/60 text-sm">{t('empty')}</p>
          ) : (
            <ul className="space-y-4">
              {data.workload.map((w) => (
                <li key={w.name} className="text-sm">
                  <span className="mb-1.5 flex items-baseline justify-between gap-3">
                    <span className="truncate">{w.name}</span>
                    <span className="text-fg/70 shrink-0 text-xs tabular-nums">
                      {t('workload.open', { count: w.open })} · {t('workload.done', { count: w.done })}
                    </span>
                  </span>
                  <span className="bg-fg/5 block h-2.5 overflow-hidden rounded-[4px]">
                    <span
                      title={`${w.name}: ${t('workload.open', { count: w.open })}`}
                      className={`${bar} block h-full bg-[var(--viz-1)]`}
                      style={{ width: `${(w.open / workMax) * 100}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </figure>
      </div>
    </section>
  )
}
