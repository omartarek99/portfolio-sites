import { Poppins } from 'next/font/google'

// The heaviest Poppins, for the large numbers on the pricing cards. Imported only by the
// pricing page, so no other page downloads it.
export const priceFont = Poppins({ weight: '800', subsets: ['latin'], variable: '--font-vz-price', display: 'swap' })
