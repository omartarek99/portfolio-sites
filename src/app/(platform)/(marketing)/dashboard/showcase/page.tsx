import type { Metadata } from 'next'
import { ArrowUpRight } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { localePath, Wrap } from '@/components/marketing/site'
import { ShowcaseForm, type ShowcaseFormLabels } from '@/components/portal/ShowcaseForm'
import { SubmitButton } from '@/components/portal/SubmitButton'
import { currentUser } from '@/lib/portal/auth'
import { db } from '@/lib/portal/db'
import { SHOWCASE_CATEGORIES, type ShowcaseCategory } from '@/lib/portal/request'
import { deleteShowcase } from '@/lib/portal/showcase'
import type { ShowcaseItem } from '@/lib/showcase'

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
  const items =
    (await sql`select id, category, title, body, url, image from showcase order by created desc`) as ShowcaseItem[]
  const categories = Object.fromEntries(
    SHOWCASE_CATEGORIES.map((key) => [key, marketing(`work.categories.${key}`)]),
  ) as Record<ShowcaseCategory, string>

  return (
    <Wrap className="vz-dash">
      <header className="vz-glass mb-6 flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <a href={localePath(locale, '/dashboard')} className="text-fg/65 hover:text-fg text-sm">
            ← {t('team.title')}
          </a>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">
            {t('team.showcase.title')}
          </h1>
          <p className="text-fg/65 mt-1 text-sm">{t('team.showcase.intro')}</p>
        </div>
        <a
          href={localePath(locale, '/services#work')}
          target="_blank"
          rel="noopener"
          className="text-sm underline underline-offset-4"
        >
          {t('team.showcase.view')}
        </a>
      </header>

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
                        <img
                          src={item.image}
                          alt=""
                          width={1440}
                          height={900}
                          loading="lazy"
                          className="aspect-[16/10] w-full object-cover"
                        />
                        <div className="p-4 text-sm">
                          <p className="font-medium" dir="auto">
                            {item.title}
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
    </Wrap>
  )
}
