import { getTranslations } from 'next-intl/server'
import { Deck } from './deck'
import { FeaturedProjects } from './featured'
import { OmarBio } from './OmarBio'
import { SectionHead, Wrap } from './site'

/** Sections shared by the Vizo pages (home, services, about). */

/** A centred service title heading one group of Recent work. */
function WorkGroup({ title, className }: { title: string; className?: string }) {
  return <h3 className={`mb-6 text-center text-2xl font-semibold tracking-tight md:text-3xl ${className ?? ''}`}>{title}</h3>
}

/** Recent work, grouped by service: websites, videos, presentations. */
export async function WorkSection() {
  const t = await getTranslations('marketing')
  return (
    <Wrap id="work">
      <SectionHead display as="h1" title={t('work.title')} subtitle={t('work.subtitle')} />
      <WorkGroup title={t('services.websites.title')} />
      <FeaturedProjects />
      <WorkGroup title={t('services.videos.title')} className="mt-14" />
      <figure className="border-fg/10 overflow-hidden rounded-2xl border bg-black">
        <video controls playsInline preload="metadata" poster="/showcase/explainer-poster.webp" className="block aspect-video w-full">
          <source src="/showcase-explainer.webm" type={'video/webm; codecs="vp9, opus"'} />
          <source src="/showcase-explainer.mp4" type="video/mp4" />
        </video>
        <figcaption className="bg-vz-bg border-fg/10 border-t p-5 font-semibold">{t('work.videoTitle')}</figcaption>
      </figure>
      <WorkGroup title={t('services.presentations.title')} className="mt-14" />
      <Deck className="w-full" />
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
          <li key={step.title} className="rounded-2xl border border-fg/10 p-6">
            <span className="text-vz-accent font-mono text-sm">0{i + 1}</span>
            <h3 className="mt-3 text-lg font-semibold">{step.title}</h3>
            <p className="mt-2 text-sm text-pretty text-fg/60">{step.body}</p>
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
      <div className="rounded-3xl border border-fg/10 bg-fg/[0.03] p-8 md:p-12">
        <h1 className="vz-title text-4xl md:text-5xl">{t('about.title')}</h1>
        <OmarBio text={t('about.body1')} />
        <OmarBio text={t('about.body2')} className="mt-3" />
      </div>
    </Wrap>
  )
}
