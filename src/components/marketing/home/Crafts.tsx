import { getLocale, getTranslations } from 'next-intl/server'
import { SERVICES } from '@/lib/portal/request'
import { dirOf, type Locale } from '@/schemas/fields'
import { FeaturedCarousel } from '../FeaturedCarousel'
import { localePath } from '../site'
import { display } from './parts'

/**
 * What we make: the six categories of Recent work as cards that turn by themselves until the
 * visitor takes over. The pictures (public/home/make) are demonstrations drawn for this section,
 * never client work; each card opens its category on Services, where the real work is.
 */
export async function Crafts() {
  const [t, a11y, locale] = await Promise.all([
    getTranslations('marketing'),
    getTranslations('common.a11y'),
    getLocale() as Promise<Locale>,
  ])
  return (
    <section id="crafts" className="mx-auto max-w-6xl px-5 py-16 md:py-24">
      <h2 className={`${display} text-[clamp(2.5rem,6vw,5rem)] leading-none`}>{t('home.crafts.title')}</h2>
      <div className="mt-6">
        <FeaturedCarousel
          as="h3"
          dir={dirOf(locale)}
          labels={{ previous: a11y('previous'), next: a11y('next') }}
          autoplay={{ pause: t('home.crafts.pause'), play: t('home.crafts.play') }}
          projects={SERVICES.map((key) => ({
            key,
            name: t(`work.categories.${key}`),
            body: t(`home.crafts.items.${key}`),
            image: `/home/make/${key}.webp`,
            url: localePath(locale, `/services#work-${key}`),
            visit: t('home.crafts.explore'),
          }))}
        />
      </div>
    </section>
  )
}
