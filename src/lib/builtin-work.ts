import { getTranslations } from 'next-intl/server'
import { FEATURED } from '@/components/marketing/featured'
import type { ShowcaseCategory } from '@/lib/portal/request'

/**
 * The work kept in the site's code (before the dashboard existed), as the dashboard lists it.
 * Its keys are what /dashboard/showcase hides or shows again (table showcase_hidden).
 */
export type BuiltInWork = {
  key: string
  category: ShowcaseCategory
  name: string
  image: string
  url?: string
}

export const siteKey = (key: string) => `site:${key}`

export async function builtInWork(): Promise<BuiltInWork[]> {
  const t = await getTranslations('marketing')
  return [
    ...FEATURED.map((p) => ({
      key: siteKey(p.key),
      category: 'websites' as const,
      name: t(`showcase.featured.${p.key}.name`),
      image: p.image,
      url: p.url,
    })),
    {
      key: 'deck',
      category: 'presentations',
      name: t('showcase.decks.name'),
      image: '/showcase/deck/slide-01.webp',
    },
    {
      key: 'explainer',
      category: 'videos',
      name: t('work.videoTitle'),
      image: '/showcase/explainer-poster.webp',
    },
  ]
}
