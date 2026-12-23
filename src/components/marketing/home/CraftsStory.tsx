import { Play } from 'lucide-react'
import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import { display, Eyebrow, pad } from './parts'

const CRAFTS = [
  { key: 'web', image: '/showcase/lusail.jpg', frame: 'browser' },
  { key: 'video', image: '/showcase/explainer-poster.webp', frame: 'video' },
  { key: 'decks', image: '/showcase/deck/slide-01.webp', frame: 'slide' },
] as const

/**
 * Chapter 3: websites, videos and slides as three full-screen panels. On wide screens with
 * scroll-driven animation the section is pinned and vertical scrolling slides the panels sideways
 * (the other way in Arabic). Elsewhere the panels simply stack.
 */
export async function CraftsStory() {
  const t = await getTranslations('marketing')
  return (
    <section id="crafts" data-chapter={t('home.chapters.crafts')} className="vz-crafts relative">
      <div className="vz-crafts-stage" data-cursor={t('home.cursor.drag')}>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 pt-10">
          <Eyebrow index={3}>{t('home.crafts.eyebrow')}</Eyebrow>
          <div aria-hidden="true" className="vz-crafts-bar bg-fg/10 hidden h-px w-40 overflow-hidden md:block">
            <span className="bg-fg block h-full w-full origin-left rtl:origin-right" />
          </div>
        </div>
        <ul className="vz-crafts-track">
          {CRAFTS.map(({ key, image, frame }, i) => (
            <li key={key} className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-24 md:py-32 md:grid-cols-[1.05fr_1fr]">
              <div className="relative">
                <span aria-hidden="true" className="vz-outline vz-title pointer-events-none absolute -top-28 -start-2 text-[clamp(7rem,16vw,14rem)] leading-none">
                  {pad(i + 1)}
                </span>
                <p className="bg-fg text-vz-bg relative inline-flex rounded-full px-4 py-1.5 text-sm">{t(`about.what.items.${key}.tag`)}</p>
                <h2 className={`${display} relative mt-6 text-[clamp(2.75rem,6.5vw,6rem)] leading-[0.95]`}>
                  {t(`about.what.items.${key}.title`)}
                </h2>
                <p className="text-fg/75 relative mt-6 max-w-md text-lg text-pretty">{t(`about.what.items.${key}.body`)}</p>
              </div>
              <div className="border-fg/10 bg-fg/[0.04] overflow-hidden rounded-4xl border p-2 shadow-2xl shadow-black/10">
                {frame === 'browser' ? (
                  <div aria-hidden="true" className="flex gap-1.5 px-3 py-2.5">
                    <span className="bg-fg/20 size-2.5 rounded-full" />
                    <span className="bg-fg/20 size-2.5 rounded-full" />
                    <span className="bg-fg/20 size-2.5 rounded-full" />
                  </div>
                ) : null}
                <div className="relative overflow-hidden rounded-3xl">
                  <Image
                    src={image}
                    alt=""
                    width={1440}
                    height={900}
                    sizes="(min-width: 768px) 560px, 100vw"
                    quality={75}
                    className="aspect-[16/10] w-full object-cover"
                  />
                  {frame === 'video' ? (
                    <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-black/20">
                      <span className="grid size-16 place-items-center rounded-full bg-white/90 text-black shadow-lg">
                        <Play className="size-6 translate-x-0.5" />
                      </span>
                    </span>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
