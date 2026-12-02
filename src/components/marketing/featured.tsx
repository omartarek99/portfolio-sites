import { getLocale, getTranslations } from 'next-intl/server'
import { dirOf, type Locale } from '@/schemas/fields'
import { FeaturedCarousel } from './FeaturedCarousel'

/**
 * Hand-picked client projects, shown first on the showcase and on the home page,
 * each linking straight to the real site. Add one: an entry here, a 1440×900
 * screenshot in public/showcase/, and its copy under
 * `showcase.featured.<key>` in both marketing.json files.
 */
export const FEATURED: { key: string; url: string; image: string }[] = [
  { key: 'anees', url: 'https://anees-qa.site/', image: '/showcase/anees.jpg' },
  { key: 'datebook', url: 'https://doha-datebook.vercel.app/', image: '/showcase/datebook.jpg' },
  { key: 'partscout', url: 'https://partscout-blond.vercel.app/#build', image: '/showcase/partscout.jpg' },
  { key: 'dayslip', url: 'https://dayslip-self.vercel.app/', image: '/showcase/dayslip.jpg' },
  { key: 'skillsignal', url: 'https://skillsignal-sigma.vercel.app/', image: '/showcase/skillsignal.jpg' },
  { key: 'bozo', url: 'https://bozo-seven.vercel.app/', image: '/showcase/bozo.jpg' },
]

export async function FeaturedProjects() {
  const [t, a11y, locale] = await Promise.all([
    getTranslations('marketing'),
    getTranslations('common.a11y'),
    getLocale() as Promise<Locale>,
  ])
  return (
    <FeaturedCarousel
      dir={dirOf(locale)}
      labels={{ previous: a11y('previous'), next: a11y('next') }}
      projects={FEATURED.map((p) => ({
        ...p,
        name: t(`showcase.featured.${p.key}.name`),
        body: t(`showcase.featured.${p.key}.body`),
        visit: t('showcase.featured.visit'),
      }))}
    />
  )
}
