import { getLocale, getTranslations } from 'next-intl/server'
import { dirOf, type Locale } from '@/schemas/fields'
import { categoryFonts } from './category-fonts'
import { Deck } from './deck'
import { websiteProjects } from './featured'
import { FeaturedCarousel, type Project } from './FeaturedCarousel'
import { NewProjectSpotlight } from './NewProjectSpotlight'
import { OmarBio } from './OmarBio'
import { SectionHead, Wrap } from './site'
import { WorkCategories, type WorkCategory } from './WorkCategories'

/** Sections shared by the Vizo pages (home, services, about). */

/** Recent work: six categories; picking one shows its work as a carousel. */
export async function WorkSection() {
  const [t, a11y, locale, websites] = await Promise.all([
    getTranslations('marketing'),
    getTranslations('common.a11y'),
    getLocale() as Promise<Locale>,
    websiteProjects(),
  ])
  // Add a piece of work to its category here; an empty category says "Coming soon".
  const work: Record<WorkCategory['key'], Project[]> = {
    websites,
    presentations: [
      { key: 'deck', name: t('showcase.decks.name'), body: t('showcase.decks.caption'), media: <Deck /> },
    ],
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
    ],
    invitations: [],
    games: [],
    menus: [],
  }
  const categories = (Object.keys(work) as WorkCategory['key'][]).map((key) => ({
    key,
    title: t(`work.categories.${key}`),
    note: work[key].length > 0 ? t('work.count', { count: work[key].length }) : t('work.soon'),
    content:
      work[key].length > 0 ? (
        <FeaturedCarousel
          dir={dirOf(locale)}
          labels={{ previous: a11y('previous'), next: a11y('next') }}
          projects={work[key]}
        />
      ) : (
        <p className="border-fg/15 text-fg/70 rounded-2xl border border-dashed p-10 text-center">
          {t('work.soonBody')}
        </p>
      ),
  }))

  return (
    <Wrap id="work">
      <SectionHead display as="h1" title={t('work.title')} subtitle={t('work.subtitle')} />
      <NewProjectSpotlight className="mb-12" />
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

/** About Omar. The heading uses the page-title font. */
export async function AboutSection() {
  const t = await getTranslations('marketing')
  return (
    <Wrap id="about">
      <div className="border-fg/10 bg-fg/[0.03] rounded-3xl border p-8 md:p-12">
        <h1 className="vz-title text-4xl md:text-5xl">{t('about.title')}</h1>
        <OmarBio text={t('about.body1')} />
        <OmarBio text={t('about.body2')} className="mt-3" />
      </div>
    </Wrap>
  )
}
