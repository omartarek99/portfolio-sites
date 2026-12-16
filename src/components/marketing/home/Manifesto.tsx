import { getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'
import { APP_NAME } from '@/lib/config'
import { Eyebrow } from './parts'

/**
 * Chapter 2: one statement in giant type. Where the browser supports scroll-driven animation the
 * section is pinned and the words light up one by one as you scroll; elsewhere it is plain text.
 * Words wrapped in *stars* in the copy get the brand gradient.
 */
export async function Manifesto() {
  const t = await getTranslations('marketing')
  const words = t('home.manifesto', { app: APP_NAME }).split(' ')
  const span = 85 / words.length
  return (
    <section id="manifesto" data-chapter={t('home.chapters.manifesto')} className="vz-manifesto relative">
      <div className="vz-pin mx-auto flex max-w-6xl flex-col items-start justify-center px-5 py-24">
        <Eyebrow index={2}>{t('home.chapters.manifesto')}</Eyebrow>
        <p className="vz-title vz-manifesto-text mt-10 text-[clamp(2.25rem,min(6.2vw,8.5svh),5.75rem)] leading-[1.02]">
          {words.map((raw, i) => {
            const marked = raw.includes('*')
            const word = raw.replaceAll('*', '')
            const style = { '--a': `${(5 + i * span).toFixed(2)}%`, '--b': `${(5 + (i + 1.5) * span).toFixed(2)}%` }
            return (
              <span key={i}>
                <span
                  className={`vz-mword inline-block ${marked ? 'bg-[linear-gradient(120deg,#2e5bff,#8b5cf6)] bg-clip-text px-[0.04em] text-transparent' : ''}`}
                  style={style as CSSProperties}
                >
                  {word}
                </span>{' '}
              </span>
            )
          })}
        </p>
      </div>
    </section>
  )
}
