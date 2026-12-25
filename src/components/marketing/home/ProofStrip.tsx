import { ArrowUpRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'
import { display } from './parts'

/**
 * Google PageSpeed Insights result for this site (desktop, Lighthouse), run on 14 Dec 2026.
 * Update the scores and link after re-running the test.
 */
const REPORT = {
  url: 'https://pagespeed.web.dev/analysis/https-portfolio-site-ten-tau-45-vercel-app/y4y91iyotw6dqbzourvb69?form_factor=desktop',
  scores: { performance: 100, accessibility: 100, bestPractices: 100, seo: 100 },
}

/**
 * This site's real PageSpeed scores; the numbers count up as they scroll into view (a CSS counter,
 * no script). Browsers without scroll-driven animation show the number. Only the home page has this.
 */
export async function ProofStrip() {
  const t = await getTranslations('marketing')
  const keys = Object.keys(REPORT.scores) as (keyof typeof REPORT.scores)[]
  return (
    <section id="proof" className="mx-auto max-w-6xl px-5 pb-16 md:pb-24">
      <h2 className={`${display} text-[clamp(2.5rem,6vw,5rem)] leading-none`}>{t('perf.title')}</h2>
      <p className="text-fg/70 mt-4 max-w-xl text-lg text-pretty">{t('perf.subtitle')}</p>
      <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
        {keys.map((key) => (
          <div key={key} className="border-fg/15 border-t pt-5">
            <dt className="text-fg/65 text-sm">{t(`perf.scores.${key}`)}</dt>
            <dd className="mt-2">
              <span className="sr-only">{REPORT.scores[key]}</span>
              <span
                aria-hidden="true"
                className={`vz-count ${display} block text-[clamp(3.5rem,7vw,6rem)] leading-none`}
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
        className="text-vz-accent mt-6 inline-flex items-center gap-1 py-2 text-sm font-medium hover:underline"
      >
        {t('perf.link')}
        <ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
      </a>
    </section>
  )
}
