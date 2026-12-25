import { ArrowRight } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'
import { btn, localePath } from '../site'
import { Mesh } from './parts'

/**
 * The slogan, almost full screen, over the desert. The words settle into place on load (transform
 * only, so the title paints at once for LCP). The home page's two actions live here and nowhere else on it.
 */
export async function HeroFilm() {
  const [t, locale] = await Promise.all([getTranslations('marketing'), getLocale()])
  const words = t('hero.title').split(' ')
  return (
    <section id="intro" className="vz-hero vz-stage isolate flex flex-col items-center justify-center overflow-hidden px-5 text-center">
      <Mesh />
      <h1 className="vz-title vz-hero-title vz-echo max-w-[14ch] text-[clamp(3.5rem,min(12.5vw,15svh),11.5rem)] leading-[0.92] text-balance">
        {words.map((word, i) => (
          <span key={i}>
            <span
              className="vz-word from-(--vz-title-start) to-(--vz-title-end) inline-block bg-linear-to-b bg-clip-text px-[0.04em] text-transparent"
              style={{ '--i': i } as CSSProperties}
            >
              {word}
            </span>{' '}
          </span>
        ))}
      </h1>
      <p className="vz-rise text-fg/85 mt-8 max-w-2xl text-base text-pretty md:text-xl">{t('hero.subtitle')}</p>
      <div className="vz-rise mt-10 flex flex-wrap justify-center gap-3">
        <a href={localePath(locale, '/request')} className={`${btn.primary} px-6 py-3 text-base`}>
          {t('cta.request')}
          <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </a>
        <a href={localePath(locale, '/services')} className={`${btn.ghost} px-6 py-3 text-base`}>
          {t('cta.work')}
        </a>
      </div>
    </section>
  )
}
