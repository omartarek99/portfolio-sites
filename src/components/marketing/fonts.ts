import { Almarai, Anton, Noto_Sans_Arabic, PT_Sans, Poppins, Urbanist } from 'next/font/google'

// Fonts (see globals.css .vz): Poppins headings and UI, PT Sans paragraphs, Anton page titles,
// Noto Sans Arabic for Arabic text and Almarai for Arabic titles and headings.
const poppins = Poppins({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-vz',
  display: 'swap',
})
const ptSans = PT_Sans({
  weight: ['400', '700'],
  subsets: ['latin'],
  variable: '--font-vz-text',
  display: 'swap',
})
const anton = Anton({ weight: '400', subsets: ['latin'], variable: '--font-vz-title', display: 'swap' })
// The Arabic families are not preloaded: a preload would make every English visitor download
// about 215 KB of Arabic type they never see. Arabic pages load them as soon as the CSS asks.
const notoArabic = Noto_Sans_Arabic({
  subsets: ['arabic'],
  variable: '--font-vz-ar',
  display: 'swap',
  preload: false,
})
const almarai = Almarai({
  weight: ['400', '700', '800'],
  subsets: ['arabic'],
  variable: '--font-vz-ar-heading',
  display: 'swap',
  preload: false,
})
// Urbanist: the rounded, tight geometric face of the About page's right-hand cards.
const urbanist = Urbanist({
  weight: ['300', '400', '500', '600'],
  subsets: ['latin'],
  variable: '--font-vz-card',
  display: 'swap',
})
/** The font variables of every Vizo page: the public site and the team dashboard. */
export const FONTS = [poppins, ptSans, anton, notoArabic, almarai, urbanist].map((font) => font.variable).join(' ')
