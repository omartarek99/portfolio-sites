import { getLocale, getTranslations } from 'next-intl/server'
import { dirOf, type Locale } from '@/schemas/fields'
import { DeckSlider } from './DeckSlider'

/** Slides of the featured presentation, exported from PowerPoint (title slide first). */
const DECK = Array.from({ length: 10 }, (_, i) => String(i + 1).padStart(2, '0'))

/** The featured deck in a slider; its title and caption come from the card around it. */
export async function Deck() {
  const [t, locale] = await Promise.all([getTranslations('marketing'), getLocale() as Promise<Locale>])
  return (
    <div className="p-3">
      <DeckSlider
        dir={dirOf(locale)}
        slides={DECK.map((n, i) => ({
          src: `/showcase/deck/slide-${n}.webp`,
          // A 320 px copy for the strip: the full 1600 px slide would load just to draw a thumbnail.
          thumb: `/showcase/deck/thumb-${n}.webp`,
          alt: t('showcase.decks.slide', { n: i + 1, total: DECK.length }),
        }))}
        labels={{
          region: t('showcase.decks.name'),
          previous: t('showcase.decks.previous'),
          next: t('showcase.decks.next'),
          goTo: DECK.map((_, i) => t('showcase.decks.goTo', { n: i + 1 })),
        }}
      />
    </div>
  )
}
