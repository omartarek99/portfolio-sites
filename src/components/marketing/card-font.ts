import { Urbanist } from 'next/font/google'

// Urbanist: the rounded, tight geometric face of the About page's cards. Imported only by the
// About page, so no other page downloads it.
export const cardFont = Urbanist({
  weight: ['300', '400', '500', '600'],
  subsets: ['latin'],
  variable: '--font-vz-card',
  display: 'swap',
})
