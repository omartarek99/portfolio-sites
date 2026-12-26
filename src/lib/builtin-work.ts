import { getTranslations } from 'next-intl/server'
import { FEATURED } from '@/components/marketing/featured'
import type { ShowcaseCategory } from '@/lib/portal/request'
import { hiddenWork, showcaseItems } from '@/lib/showcase'
import { fileKind } from '@/lib/uploads'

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

/**
 * Pictures of the real work in each category, newest first, for the home page: the first picture of
 * each piece added from the dashboard, then the built-in work, without anything the admin hid.
 * A piece with no picture (only a video or a PowerPoint file) is left out.
 */
export async function workPictures(): Promise<Partial<Record<ShowcaseCategory, string[]>>> {
  const [added, builtIn, hidden] = await Promise.all([showcaseItems(), builtInWork(), hiddenWork()])
  const pictures: Partial<Record<ShowcaseCategory, string[]>> = {}
  const add = (category: ShowcaseCategory, src: string | undefined) => src && (pictures[category] ??= []).push(src)
  for (const item of added) add(item.category, [item.image, ...item.files].find((file) => file && fileKind(file) === 'image'))
  for (const work of builtIn) if (!hidden.includes(work.key)) add(work.category, work.image)
  return pictures
}
