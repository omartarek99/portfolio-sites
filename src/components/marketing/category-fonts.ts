import { Bricolage_Grotesque, El_Messiri } from 'next/font/google'

/**
 * Display faces for the six category names in Recent work (globals.css `.vz-category`).
 * Not preloaded: only the Services page draws them, each language one of the two.
 */
const latin = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-vz-category',
  display: 'swap',
  preload: false,
})
const arabic = El_Messiri({
  subsets: ['arabic'],
  variable: '--font-vz-category-ar',
  display: 'swap',
  preload: false,
})

export const categoryFonts = `${latin.variable} ${arabic.variable}`
