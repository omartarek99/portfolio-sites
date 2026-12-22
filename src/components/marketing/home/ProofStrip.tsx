import { ArrowUpRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'
import { REPORT } from '../Performance'
import { display, Eyebrow } from './parts'

/**
 * Chapter 4: this site's real PageSpeed scores as giant numbers that count up as they scroll
 * into view (a CSS counter, no script). Browsers without scroll-driven animation show the number.
 */
export async function ProofStrip() {
  const t = await getTranslations('marketing')
  const keys = Object.keys(REPORT.scores) as (keyof typeof REPORT.scores)[]
  return (
    <section id="proof" data-chapter={t('home.chapters.proof')} className="mx-auto max-w-6xl px-5 py-28 md:py-40">
      <Eyebrow index={4}>{t('home.chapters.proof')}</Eyebrow>
      <h2 className={`${display} mt-8 text-[clamp(3rem,9vw,8.5rem)] leading-[0.92]`}>{t('perf.title')}</h2>
      <p className="text-fg/70 mt-6 max-w-xl text-lg text-pretty">{t('perf.subtitle')}</p>
      <dl className="mt-16 grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-4">
        {keys.map((key) => (
          <div key={key} className="border-fg/15 vz-reveal border-t pt-6">
            <dt className="text-fg/65 text-sm tracking-wide uppercase">{t(`perf.scores.${key}`)}</dt>
            <dd className="mt-3">
              <span className="sr-only">{REPORT.scores[key]}</span>
              <span
                aria-hidden="true"
                className={`vz-count ${display} block text-[clamp(4rem,9vw,8rem)] leading-none`}
                style={{ '--to': REPORT.scores[key] } as CSSProperties}
              >
                <span>{REPORT.scores[key]}</span>
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <a
        href={REPORT.url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-vz-accent mt-10 inline-flex items-center gap-1 py-2 text-sm font-medium hover:underline"
      >
        {t('perf.link')}
        <ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
      </a>
    </section>
  )
}
