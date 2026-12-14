import { ArrowUpRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { cn } from '@/lib/utils'
import { FEATURED } from './featured'
import { NewBadge } from './NewBadge'

/**
 * The newest project (the `isNew` entry in FEATURED) as one glowing card.
 * The whole card is a link to the live site. Renders nothing when no project is marked new.
 */
export async function NewProjectSpotlight({ className }: { className?: string }) {
  const project = FEATURED.find((p) => p.isNew)
  if (!project) return null
  const t = await getTranslations('marketing.showcase.featured')
  const name = t(`${project.key}.name`)

  return (
    <div className={cn('vz-aura relative rounded-3xl', className)}>
      <a
        href={project.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group bg-vz-bg border-fg/10 relative grid overflow-hidden rounded-3xl border md:grid-cols-[1.35fr_1fr]"
      >
        <div className="relative overflow-hidden">
          <img
            src={project.image}
            alt=""
            width={1440}
            height={900}
            fetchPriority="high"
            className="aspect-[16/10] size-full object-cover transition duration-700 group-hover:scale-[1.04] motion-reduce:transition-none"
          />
          <NewBadge label={t('new')} className="absolute start-4 top-4" />
        </div>
        <div className="flex flex-col justify-center gap-4 p-6 md:p-10">
          <p className="text-vz-accent text-sm font-semibold">{t('spotlight')}</p>
          <h2 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">{name}</h2>
          <p className="text-fg/70 text-pretty">{t(`${project.key}.body`)}</p>
          <span className="bg-fg text-vz-bg mt-2 inline-flex items-center gap-2 self-start rounded-lg px-5 py-2.5 text-sm font-medium transition group-hover:gap-3">
            {t('explore')}
            <ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </span>
        </div>
      </a>
    </div>
  )
}
