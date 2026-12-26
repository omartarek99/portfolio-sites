import { getLocale, getTranslations } from 'next-intl/server'
import { workPictures } from '@/lib/builtin-work'
import { SERVICES } from '@/lib/portal/request'
import { dirOf, type Locale } from '@/schemas/fields'
import { FeaturedCarousel } from '../FeaturedCarousel'
import { localePath } from '../site'
import type { Cover } from '../WorkCover'
import { display } from './parts'

/** Categories shown as more than one picture, once they have enough: invitations are phone screens, so tall columns fit. */
const SEVERAL: Partial<Record<(typeof SERVICES)[number], { layout: 'grid' | 'columns'; count: number }>> = {
  websites: { layout: 'grid', count: 4 },
  invitations: { layout: 'columns', count: 3 },
}

/** The newest real work of a category; a category with none keeps its drawing (public/home/make). */
function coverOf(key: (typeof SERVICES)[number], pictures: string[] = []): Cover {
  const several = SEVERAL[key]
  if (several && pictures.length >= several.count)
    return { layout: several.layout, pictures: pictures.slice(0, several.count) }
  // Slides and game screens are wider than the card: keep the start of their text, crop the end.
  const wide = key === 'presentations' || key === 'games'
  return { layout: 'one', pictures: [pictures[0] ?? `/home/make/${key}.webp`], from: wide ? 'left' : 'top' }
}

/**
 * What we make: the six categories of Recent work, each with pictures of its real work, as cards
 * that turn by themselves until the visitor takes over. Each card opens its category on Services.
 */
export async function Crafts() {
  const [t, a11y, locale, pictures] = await Promise.all([
    getTranslations('marketing'),
    getTranslations('common.a11y'),
    getLocale() as Promise<Locale>,
    workPictures(),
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
            cover: coverOf(key, pictures[key]),
            url: localePath(locale, `/services#work-${key}`),
            visit: t('home.crafts.explore'),
          }))}
        />
      </div>
    </section>
  )
}
