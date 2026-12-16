import { getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'
import { display, Eyebrow, pad } from './parts'

const STEPS = ['bilingual', 'fast', 'clear', 'support'] as const

/**
 * Chapter 6: how we work, along a line that draws itself as you scroll. On wide screens the steps
 * alternate sides of the line (mirrored in Arabic); on phones the line runs down the start edge.
 */
export async function ProcessLine() {
  const t = await getTranslations('marketing')
  return (
    <section id="process" data-chapter={t('home.chapters.process')} className="mx-auto max-w-6xl px-5 py-24 md:py-32">
      <Eyebrow index={6}>{t('home.chapters.process')}</Eyebrow>
      <h2 className={`${display} mt-8 text-[clamp(3rem,9vw,8.5rem)] leading-[0.92]`}>{t('about.how.title')}</h2>
      <ol className="vz-process relative mt-20">
        <span aria-hidden="true" className="bg-fg/15 absolute inset-y-0 start-4 w-px md:start-1/2">
          <span className="vz-process-fill block size-full origin-top bg-[linear-gradient(#2e5bff,#8b5cf6)]" />
        </span>
        {STEPS.map((key, i) => {
          const even = i % 2 === 0
          return (
            <li
              key={key}
              className={`vz-reveal-side relative ps-14 pb-20 last:pb-0 md:w-1/2 ${even ? 'md:ps-0 md:pe-20' : 'md:ms-[50%] md:ps-20'}`}
              style={{ '--side': even ? -1 : 1 } as CSSProperties}
            >
              <span
                aria-hidden="true"
                className={`bg-vz-bg border-fg absolute top-3 start-2.5 size-3 rounded-full border-2 ${even ? 'md:start-auto md:-end-1.5' : 'md:-start-1.5'}`}
              />
              <span aria-hidden="true" className="vz-outline vz-title block text-[clamp(4rem,8vw,7rem)] leading-none">
                {pad(i + 1)}
              </span>
              <h3 className="vz-title mt-4 text-[clamp(1.75rem,3.5vw,3rem)] leading-none">{t(`about.how.items.${key}.title`)}</h3>
              <p className="text-fg/70 mt-4 max-w-md text-lg text-pretty">{t(`about.how.items.${key}.body`)}</p>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
