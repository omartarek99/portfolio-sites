import { ArrowUpRight } from 'lucide-react'
import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'
import { FEATURED } from '../featured'
import { NewBadge } from '../NewBadge'
import { display, Eyebrow, pad } from './parts'
import { WorkSnap } from './WorkSnap'

/**
 * Chapter 5: every featured website as a near full-screen card. The cards stick under the header
 * and each one slides over the last, like a deck; one scroll step brings in the next site (WorkSnap). The newest (`isNew`) leads, with its glow.
 */
export async function WorkStack() {
  const t = await getTranslations('marketing')
  return (
    <section
      id="work"
      data-chapter={t('home.chapters.work')}
      className="mx-auto max-w-6xl px-5 py-24 md:py-32"
    >
      <Eyebrow index={5}>{t('home.work.eyebrow')}</Eyebrow>
      <h2 className={`${display} mt-8 text-[clamp(3rem,9vw,8.5rem)] leading-[0.92]`}>
        {t('home.work.title')}
      </h2>
      <p className="text-fg/70 mt-6 max-w-xl text-lg">{t('home.work.subtitle')}</p>
      <ul id="work-deck" className="vz-stack mt-16" style={{ '--n': FEATURED.length } as CSSProperties}>
        {FEATURED.map((project, i) => {
          const name = t(`showcase.featured.${project.key}.name`)
          return (
            <li key={project.key} className="vz-stack-card" style={{ '--i': i } as CSSProperties}>
              <div className="relative origin-top">
                <a
                  href={project.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cursor={t('home.cursor.view')}
                  className="group border-fg/10 relative block h-full overflow-hidden rounded-[2.5rem] border bg-black"
                >
                  <Image
                    src={project.image}
                    alt=""
                    fill
                    sizes="(min-width: 1152px) 1112px, 100vw"
                    quality={75}
                    className="object-cover object-top transition duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-linear-to-t from-black/85 via-black/25 to-black/10"
                  />
                  <div className="absolute inset-x-0 top-0 flex items-center justify-between p-6 md:p-8">
                    <span className="font-mono text-sm text-white/75">
                      {pad(i + 1)} / {pad(FEATURED.length)}
                    </span>
                    {project.isNew ? <NewBadge label={t('showcase.featured.new')} /> : null}
                  </div>
                  <div className="absolute inset-x-0 bottom-0 flex flex-col gap-4 p-6 text-white md:flex-row md:items-end md:justify-between md:p-10">
                    <div className="max-w-2xl">
                      <h3 className="vz-title text-[clamp(2.25rem,6vw,5.5rem)] leading-[0.95]">{name}</h3>
                      <p className="mt-3 max-w-lg text-sm text-pretty text-white/80 md:text-base">
                        {t(`showcase.featured.${project.key}.body`)}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black transition group-hover:gap-3 md:self-end">
                      {t('showcase.featured.visit')}
                      <ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                    </span>
                  </div>
                </a>
              </div>
            </li>
          )
        })}
      </ul>
      <WorkSnap listId="work-deck" />
    </section>
  )
}
