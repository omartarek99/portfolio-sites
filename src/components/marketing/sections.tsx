import { Clapperboard, CodeXml, Gauge, Languages, LifeBuoy, ListChecks, Presentation } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { dirOf, type Locale } from '@/schemas/fields'
import { categoryFonts } from './category-fonts'
import { Deck } from './deck'
import { websiteProjects } from './featured'
import { hiddenWork, showcaseItems } from '@/lib/showcase'
import { siteKey } from '@/lib/builtin-work'
import { ServiceRequest } from './ServiceRequest'
import { ShowcaseMedia } from './ShowcaseMedia'
import { fileKind } from '@/lib/uploads'
import { FeaturedCarousel, type Project } from './FeaturedCarousel'
import { OmarBio } from './OmarBio'
import { btn, localePath, SectionHead, Wrap } from './site'
import { WorkCategories, type WorkCategory } from './WorkCategories'

/** Sections shared by the Vizo pages (home, services, about). */

/** Recent work: six categories; picking one shows its work as a carousel. */
export async function WorkSection() {
  const [t, a11y, locale, websites, added, hidden] = await Promise.all([
    getTranslations('marketing'),
    getTranslations('common.a11y'),
    getLocale() as Promise<Locale>,
    websiteProjects(),
    showcaseItems(),
    hiddenWork(),
  ])
  const shown = (key: string) => !hidden.includes(key)
  // Add a piece of work to its category here; an empty category says "Coming soon".
  const work: Record<WorkCategory['key'], Project[]> = {
    websites: websites.filter((p) => shown(siteKey(p.key))),
    presentations: [
      // Built-in work the admin hid from /dashboard/showcase is left out (see builtin-work.ts).
      { key: 'deck', name: t('showcase.decks.name'), body: t('showcase.decks.caption'), media: <Deck /> },
    ].filter((p) => shown(p.key)),
    videos: [
      {
        key: 'explainer',
        name: t('work.videoTitle'),
        media: (
          <video
            controls
            playsInline
            preload="metadata"
            poster="/showcase/explainer-poster.webp"
            className="block aspect-video w-full bg-black"
          >
            <source src="/showcase-explainer.webm" type={'video/webm; codecs="vp9, opus"'} />
            <source src="/showcase-explainer.mp4" type="video/mp4" />
          </video>
        ),
      },
    ].filter((p) => shown(p.key)),
    invitations: [],
    games: [],
    menus: [],
  }
  // Work the admin added from /dashboard/showcase comes first in its category, newest first.
  for (const item of [...added].reverse()) {
    work[item.category].unshift({
      key: item.id,
      name: item.title,
      body: item.body || undefined,
      url: item.url || undefined,
      image: item.image,
      // Several files, a video or a presentation get the viewer; a single picture keeps the plain linked image.
      media:
        item.files.length > 1 || fileKind(item.files[0] ?? '') !== 'image' ? (
          <ShowcaseMedia files={item.files} label={t.raw('work.file') as string} />
        ) : undefined,
      visit: t('showcase.featured.visit'),
    })
  }
  const categories = (Object.keys(work) as WorkCategory['key'][]).map((key) => ({
    key,
    title: t(`work.categories.${key}`),
    note: work[key].length > 0 ? t('work.count', { count: work[key].length }) : t('work.soon'),
    content: (
      <>
        {work[key].length > 0 ? (
          <FeaturedCarousel
            dir={dirOf(locale)}
            labels={{ previous: a11y('previous'), next: a11y('next') }}
            projects={work[key]}
          />
        ) : (
          <p className="border-fg/15 text-fg/70 rounded-2xl border border-dashed p-10 text-center">
            {t('work.soonBody')}
          </p>
        )}
        {/* Examples first, then the way to ask for one. */}
        <div className="mt-10 flex justify-center">
          <ServiceRequest service={key} />
        </div>
      </>
    ),
  }))

  return (
    <Wrap id="work">
      <SectionHead display as="h1" title={t('work.title')} subtitle={t('work.subtitle')} />
      <div className={categoryFonts}>
        <WorkCategories categories={categories} />
      </div>
    </Wrap>
  )
}

/** How it works: three steps. */
export async function StepsSection() {
  const t = await getTranslations('marketing')
  const steps = t.raw('steps.items') as { title: string; body: string }[]
  return (
    <Wrap>
      <SectionHead title={t('steps.title')} />
      <ol className="grid gap-4 md:grid-cols-3">
        {steps.map((step, i) => (
          <li key={step.title} className="border-fg/10 rounded-2xl border p-6">
            <span className="text-vz-accent font-mono text-sm">0{i + 1}</span>
            <h3 className="mt-3 text-lg font-semibold">{step.title}</h3>
            <p className="text-fg/60 mt-2 text-sm text-pretty">{step.body}</p>
          </li>
        ))}
      </ol>
    </Wrap>
  )
}

/** Tools the team builds with. Product names, so they are the same in both languages. */
const TOOLKIT = [
  'Next.js',
  'React',
  'TypeScript',
  'Tailwind CSS',
  'Three.js',
  'Node.js',
  'PostgreSQL',
  'Vercel',
  'Figma',
]

/** The About page: who the team is, what it makes, how it works and its tools. The heading uses the page-title font. */
export async function AboutSection() {
  const [t, locale] = await Promise.all([getTranslations('marketing'), getLocale()])
  const services = [
    { key: 'web', Icon: CodeXml },
    { key: 'video', Icon: Clapperboard },
    { key: 'decks', Icon: Presentation },
  ] as const
  const values = [
    { key: 'bilingual', Icon: Languages },
    { key: 'fast', Icon: Gauge },
    { key: 'clear', Icon: ListChecks },
    { key: 'support', Icon: LifeBuoy },
  ] as const
  const card = 'border-fg/10 bg-fg/[0.03] rounded-2xl border p-6'
  const icon = 'bg-vz-accent/10 text-vz-accent grid size-11 place-items-center rounded-xl'
  return (
    <Wrap id="about">
      <div className="border-fg/10 bg-fg/[0.03] rounded-3xl border p-8 md:p-12">
        <p className="text-vz-accent text-sm font-semibold tracking-[0.14em] uppercase">
          {t('about.eyebrow')}
        </p>
        <h1 className="vz-title mt-3 text-4xl md:text-5xl">{t('about.title')}</h1>
        <OmarBio text={t('about.body1')} />
        <OmarBio text={t('about.body2')} className="mt-3" />
      </div>

      <section className="mt-20" aria-labelledby="about-what">
        <h2 id="about-what" className="text-2xl font-semibold tracking-tight md:text-3xl">
          {t('about.what.title')}
        </h2>
        <p className="text-fg/65 mt-2">{t('about.what.subtitle')}</p>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {services.map(({ key, Icon }) => (
            <li key={key} className={card}>
              <span className={icon}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-lg font-medium">{t(`about.what.items.${key}.title`)}</h3>
              <p className="text-fg/70 mt-2 text-sm leading-relaxed">{t(`about.what.items.${key}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-20" aria-labelledby="about-how">
        <h2 id="about-how" className="text-2xl font-semibold tracking-tight md:text-3xl">
          {t('about.how.title')}
        </h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {values.map(({ key, Icon }) => (
            <li key={key} className={`${card} flex gap-4`}>
              <span className={`${icon} shrink-0`}>
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span>
                <h3 className="font-medium">{t(`about.how.items.${key}.title`)}</h3>
                <p className="text-fg/70 mt-1 text-sm leading-relaxed">{t(`about.how.items.${key}.body`)}</p>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-20" aria-labelledby="about-tools">
        <h2 id="about-tools" className="text-2xl font-semibold tracking-tight md:text-3xl">
          {t('about.tools')}
        </h2>
        <ul className="mt-6 flex flex-wrap gap-2" dir="ltr">
          {TOOLKIT.map((tool) => (
            <li key={tool} className="border-fg/15 text-fg/80 rounded-full border px-4 py-1.5 text-sm">
              {tool}
            </li>
          ))}
        </ul>
      </section>

      <div className="border-fg/10 mt-20 flex flex-col items-start justify-between gap-6 rounded-3xl border bg-[linear-gradient(135deg,rgb(46_91_255/0.12),rgb(139_92_246/0.1))] p-8 md:flex-row md:items-center md:p-10">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{t('about.cta.title')}</h2>
          <p className="text-fg/70 mt-2">{t('about.cta.body')}</p>
        </div>
        <a href={localePath(locale, '/services#work')} className={`${btn.primary} shrink-0`}>
          {t('about.cta.button')}
        </a>
      </div>
    </Wrap>
  )
}
