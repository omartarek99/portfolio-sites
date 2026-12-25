import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import { display } from './parts'

const CRAFTS = [
  { key: 'web', image: '/showcase/lusail.jpg' },
  { key: 'video', image: '/showcase/explainer-poster.webp' },
  { key: 'decks', image: '/showcase/deck/slide-01.webp' },
] as const

/** What we make: websites, videos and presentations side by side, all visible at once. */
export async function Crafts() {
  const t = await getTranslations('marketing')
  return (
    <section id="crafts" className="mx-auto max-w-6xl px-5 py-16 md:py-24">
      <h2 className={`${display} text-[clamp(2.5rem,6vw,5rem)] leading-none`}>{t('home.crafts.title')}</h2>
      <ul className="mt-10 grid gap-10 md:grid-cols-3 md:gap-6">
        {CRAFTS.map(({ key, image }) => (
          <li key={key}>
            <Image
              src={image}
              alt=""
              width={1440}
              height={900}
              sizes="(min-width: 1152px) 360px, (min-width: 768px) 33vw, 100vw"
              quality={75}
              className="border-fg/10 aspect-[16/10] w-full rounded-3xl border object-cover"
            />
            <h3 className="mt-5 text-xl font-semibold tracking-tight">{t(`home.crafts.items.${key}.title`)}</h3>
            <p className="text-fg/70 mt-2 text-pretty">{t(`home.crafts.items.${key}.body`)}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
