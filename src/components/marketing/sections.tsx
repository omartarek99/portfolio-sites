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
import { SlideParagraph } from './SlideParagraph'
import { btn, localePath, SectionHead, Wrap } from './site'
import { WorkCategories, type WorkCategory } from './WorkCategories'

/** Sections of the Services and About pages. */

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

/** The About page: who the team is, how it works, and the way to get in touch. */
export async function AboutSection() {
  const [t, locale] = await Promise.all([getTranslations('marketing'), getLocale()])
  const values = ['team', 'bilingual', 'clear'] as const
  return (
    <Wrap id="about">
      <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <h1 className="vz-title text-4xl md:text-6xl">{t('about.title')}</h1>
          <SlideParagraph text={t('about.body')} className="text-fg/75 mt-6 max-w-xl text-lg" />
          <a href={localePath(locale, '/request')} className={`${btn.primary} mt-8`}>
            {t('about.cta')}
          </a>
        </div>
        <ul className="space-y-4">
          {values.map((key, i) => {
            const lead = i === 1
            return (
              <li
                key={key}
                className={`rounded-5xl border p-7 md:p-8 ${lead ? 'bg-fg text-vz-bg border-transparent' : 'border-fg/10 bg-fg/[0.04]'}`}
              >
                <h2 className="text-2xl leading-tight font-semibold">{t(`about.values.${key}.title`)}</h2>
                <p className={`mt-3 text-base leading-relaxed ${lead ? 'text-vz-bg/75' : 'text-fg/70'}`}>
                  {t(`about.values.${key}.body`)}
                </p>
              </li>
            )
          })}
        </ul>
      </div>
    </Wrap>
  )
}
