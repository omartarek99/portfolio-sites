import type { Metadata } from 'next'
import { ArrowUpRight } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { ShowcaseFile } from '@/components/marketing/ShowcaseMedia'
import { localePath } from '@/components/marketing/site'
import { DashboardTitle } from '@/components/portal/DashboardNav'
import { ShowcaseForm, type ShowcaseFormLabels } from '@/components/portal/ShowcaseForm'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { builtInWork } from '@/lib/builtin-work'
import { currentUser } from '@/lib/portal/auth'
import { db } from '@/lib/portal/db'
import { SHOWCASE_CATEGORIES, type ShowcaseCategory } from '@/lib/portal/request'
import { deleteShowcase, setBuiltInHidden } from '@/lib/portal/showcase'
import { filesOf, type ShowcaseItem } from '@/lib/showcase'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('portal'))('team.showcase.title'), robots: { index: false } }
}

const chip = 'rounded-full border border-fg/15 px-2.5 py-0.5 text-xs'
const small = 'text-fg/60 rounded-md px-2 py-1 text-xs transition'

/**
 * The admin's Showcase: one tab per Recent work category. Each lists its examples (the work built
 * into the site, which can be hidden, and the work added here, which can be deleted) beside the
 * form to add more, already set to that category.
 */
export default async function ShowcaseAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ cat?: string }>
}) {
  const [t, marketing, locale, user, { cat }] = await Promise.all([
    getTranslations('portal'),
    getTranslations('marketing'),
    getLocale(),
    currentUser(),
    searchParams,
  ])
  if (!user) redirect(localePath(locale, '/login'))
  if (user.role !== 'admin') notFound()
  const current: ShowcaseCategory = SHOWCASE_CATEGORIES.find((key) => key === cat) ?? 'websites'
  const sql = await db()
  const [rows, hiddenRows, builtIn] = await Promise.all([
    sql`select id, category, title, body, url, image, files from showcase order by created desc`,
    sql`select key from showcase_hidden`,
    builtInWork(),
  ])
  const items = (rows as (Omit<ShowcaseItem, 'files'> & { files: string })[]).map((row) => ({
    ...row,
    files: filesOf(row),
  }))
  const hidden = new Set((hiddenRows as { key: string }[]).map((row) => row.key))
  const categories = Object.fromEntries(
    SHOWCASE_CATEGORIES.map((key) => [key, marketing(`work.categories.${key}`)]),
  ) as Record<ShowcaseCategory, string>
  const count = (key: ShowcaseCategory) =>
    items.filter((i) => i.category === key).length +
    builtIn.filter((w) => w.category === key && !hidden.has(w.key)).length
  const added = items.filter((i) => i.category === current)
  const kept = builtIn.filter((w) => w.category === current)

  return (
    <div>
      <DashboardTitle title={t('team.showcase.title')} subtitle={t('team.showcase.intro')} />
      <p className="-mt-2 mb-6">
        <a
          href={localePath(locale, '/services#work')}
          target="_blank"
          rel="noopener"
          className="text-fg/70 hover:text-fg text-sm underline underline-offset-4"
        >
          {t('team.showcase.view')}
        </a>
      </p>

      {/* One tab per category; the number is what Recent work shows in it. */}
      <nav aria-label={t('team.showcase.sections')} className="mb-6 flex flex-wrap gap-2">
        {SHOWCASE_CATEGORIES.map((key) => (
          <a
            key={key}
            href={localePath(locale, `/dashboard/showcase?cat=${key}`)}
            aria-current={key === current ? 'page' : undefined}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${
              key === current
                ? 'border-fg bg-fg text-vz-bg font-medium'
                : 'vz-glass-soft border-fg/15 text-fg/75 hover:text-fg'
            }`}
          >
            {categories[key]}
            <span className={key === current ? 'opacity-70' : 'text-fg/50'}>{count(key)}</span>
          </a>
        ))}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <section className="vz-glass self-start p-6">
          <ShowcaseForm
            labels={t.raw('team.showcase.form') as ShowcaseFormLabels}
            categories={categories}
            uploads={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
            defaultCategory={current}
          />
        </section>

        <section className="vz-glass p-6" aria-labelledby="showcase-list">
          <h2 id="showcase-list" className="mb-4 flex items-center justify-between text-xl font-medium">
            {t('team.showcase.examples', { category: categories[current] })}
            <span className={chip}>{count(current)}</span>
          </h2>
          {added.length === 0 && kept.length === 0 && (
            <p className="text-fg/60 text-sm">{t('team.showcase.emptyCategory')}</p>
          )}
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {added.map((item) => (
              <li key={item.id} className="vz-glass-soft overflow-hidden">
                <ShowcaseFile src={item.image} compact className="aspect-[16/10] w-full object-cover" />
                <div className="p-4 text-sm">
                  <p className="flex items-center justify-between gap-2 font-medium" dir="auto">
                    {item.title}
                    {item.files.length > 1 && (
                      <span className={chip}>{t('team.showcase.files', { count: item.files.length })}</span>
                    )}
                  </p>
                  {item.body && (
                    <p className="text-fg/70 mt-1 line-clamp-3" dir="auto">
                      {item.body}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    {item.url ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs underline underline-offset-4"
                      >
                        {t('team.showcase.visit')}
                        <ArrowUpRight className="size-3" aria-hidden="true" />
                      </a>
                    ) : (
                      <span />
                    )}
                    <form action={deleteShowcase}>
                      <input type="hidden" name="id" value={item.id} />
                      <SubmitButton
                        confirm={t('team.showcase.confirm')}
                        className={`${small} hover:text-vz-danger`}
                      >
                        {t('team.showcase.delete')}
                      </SubmitButton>
                    </form>
                  </div>
                </div>
              </li>
            ))}
            {kept.map((work) => {
              const off = hidden.has(work.key)
              return (
                <li key={work.key} className={`vz-glass-soft overflow-hidden ${off ? 'opacity-55' : ''}`}>
                  <img
                    src={work.image}
                    alt=""
                    width={1440}
                    height={900}
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover"
                  />
                  <div className="p-4 text-sm">
                    <p className="flex items-center justify-between gap-2 font-medium" dir="auto">
                      {work.name}
                      <span className={chip}>
                        {off ? t('team.showcase.hidden') : t('team.showcase.builtIn')}
                      </span>
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      {work.url ? (
                        <a
                          href={work.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs underline underline-offset-4"
                        >
                          {t('team.showcase.visit')}
                          <ArrowUpRight className="size-3" aria-hidden="true" />
                        </a>
                      ) : (
                        <span />
                      )}
                      <form action={setBuiltInHidden}>
                        <input type="hidden" name="key" value={work.key} />
                        <input type="hidden" name="hide" value={off ? '0' : '1'} />
                        <SubmitButton className={`${small} hover:text-fg`}>
                          {off ? t('team.showcase.show') : t('team.showcase.hide')}
                        </SubmitButton>
                      </form>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}
