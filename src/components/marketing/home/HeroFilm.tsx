import { ArrowDown, ArrowRight } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'
import { ProfileIcon } from '../AccountLink'
import { btn, localePath } from '../site'
import { Mesh } from './parts'

/**
 * Chapter 1: the slogan, full screen, over a soft moving gradient. The words settle into place on
 * load (transform only, so the title paints at once for LCP). On desktop the section is pinned for
 * a while and the copy scales up and fades out as you scroll (globals.css, .vz-hero).
 */
export async function HeroFilm() {
  const [t, locale] = await Promise.all([getTranslations('marketing'), getLocale()])
  const words = t('hero.title').split(' ')
  return (
    <section id="intro" data-chapter={t('home.chapters.intro')} className="vz-hero relative">
      <div className="vz-stage isolate flex flex-col items-center justify-center overflow-hidden px-5 text-center">
        <Mesh />
        <div className="absolute inset-x-0 top-0 z-10">
          <ProfileIcon />
        </div>
        <div className="vz-hero-copy flex flex-col items-center">
          <h1 className="vz-title vz-hero-title vz-echo max-w-[14ch] text-[clamp(3.5rem,min(12.5vw,17svh),11.5rem)] leading-[0.92] text-balance">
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
          <a href={localePath(locale, '/services#work')} className={`vz-rise mt-10 ${btn.primary} px-6 py-3 text-base`}>
            {t('cta.request')}
            <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </a>
        </div>
        <a
          href="#manifesto"
          className="vz-rise text-fg/60 hover:text-fg absolute bottom-6 flex flex-col items-center gap-2 text-xs tracking-[0.2em] uppercase"
        >
          {t('home.scroll')}
          <ArrowDown className="vz-bob size-4" aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}
