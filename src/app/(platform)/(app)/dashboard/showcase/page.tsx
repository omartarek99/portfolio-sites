import type { Metadata } from 'next'
import { ArrowUpRight } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { localePath } from '@/components/marketing/site'
import { DashboardTitle } from '@/components/portal/DashboardNav'
import { ShowcaseForm, type ShowcaseFormLabels } from '@/components/portal/ShowcaseForm'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { currentUser } from '@/lib/portal/auth'
import { db } from '@/lib/portal/db'
import { SHOWCASE_CATEGORIES, type ShowcaseCategory } from '@/lib/portal/request'
import { deleteShowcase } from '@/lib/portal/showcase'
import { filesOf, type ShowcaseItem } from '@/lib/showcase'
import { ShowcaseFile } from '@/components/marketing/ShowcaseMedia'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('portal'))('team.showcase.title'), robots: { index: false } }
}

const chip = 'rounded-full border border-fg/15 px-2.5 py-0.5 text-xs'

/** The admin adds work to Recent work on the Services page, under one of its six categories. */
export default async function ShowcaseAdminPage() {
  const [t, marketing, locale, user] = await Promise.all([
    getTranslations('portal'),
    getTranslations('marketing'),
    getLocale(),
    currentUser(),
  ])
  if (!user) redirect(localePath(locale, '/login'))
  if (user.role !== 'admin') notFound()
  const sql = await db()
  const items = (
    (await sql`select id, category, title, body, url, image, files from showcase order by created desc`) as (Omit<
      ShowcaseItem,
      'files'
    > & { files: string })[]
  ).map((row) => ({ ...row, files: filesOf(row) }))
  const categories = Object.fromEntries(
    SHOWCASE_CATEGORIES.map((key) => [key, marketing(`work.categories.${key}`)]),
  ) as Record<ShowcaseCategory, string>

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

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <section className="vz-glass self-start p-6">
          <ShowcaseForm
            labels={t.raw('team.showcase.form') as ShowcaseFormLabels}
            categories={categories}
            uploads={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
          />
        </section>

        <section className="vz-glass p-6" aria-labelledby="showcase-list">
          <h2 id="showcase-list" className="mb-4 text-xl font-medium">
            {t('team.showcase.added')}
          </h2>
          {items.length === 0 && <p className="text-fg/60 text-sm">{t('team.showcase.empty')}</p>}
          <div className="space-y-6">
            {SHOWCASE_CATEGORIES.map((key) => {
              const group = items.filter((item) => item.category === key)
              if (group.length === 0) return null
              return (
                <div key={key}>
                  <h3 className="text-fg/70 mb-2 flex items-center justify-between text-sm font-medium">
                    {categories[key]}
                    <span className={chip}>{group.length}</span>
                  </h3>
                  <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {group.map((item) => (
                      <li key={item.id} className="vz-glass-soft overflow-hidden">
                        <ShowcaseFile src={item.image} className="aspect-[16/10] w-full object-cover" />
                        <div className="p-4 text-sm">
                          <p className="flex items-center justify-between gap-2 font-medium" dir="auto">
                            {item.title}
                            {item.files.length > 1 && (
                              <span className={chip}>
                                {t('team.showcase.files', { count: item.files.length })}
                              </span>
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
                                className="text-fg/60 hover:text-vz-danger rounded-md px-2 py-1 text-xs transition"
                              >
                                {t('team.showcase.delete')}
                              </SubmitButton>
                            </form>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
