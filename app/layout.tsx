import localFont from 'next/font/local'
import type { Metadata } from 'next'
import './globals.css'
const galleryDisplay = localFont({
  src: '../node_modules/@fontsource/bodoni-moda/files/bodoni-moda-latin-400-normal.woff2',
  variable: '--gallery-display',
  preload: false,
})
const galleryText = localFont({
  src: '../node_modules/@fontsource/nunito-sans/files/nunito-sans-latin-400-normal.woff2',
  variable: '--gallery-text',
  preload: false,
})
const title = localFont({
  src: [
    {
      path: '../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2',
      weight: '500',
    },
    {
      path: '../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff2',
      weight: '500',
      style: 'italic',
    },
  ],
  variable: '--serif',
  display: 'swap',
})
const ui = localFont({
  src: [
    { path: '../node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2', weight: '400' },
    { path: '../node_modules/@fontsource/inter/files/inter-latin-500-normal.woff2', weight: '500' },
  ],
  variable: '--sans',
})
const arabic = localFont({
  src: '../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2',
  variable: '--arabic',
  preload: false,
})
const arabicTitle = localFont({
  src: '../node_modules/@fontsource/amiri/files/amiri-arabic-400-normal.woff2',
  variable: '--amiri',
  preload: false,
})
const name = 'Lusail Marina Twin Towers — Explore'
const description =
  'Explore both towers on Lusail Marina in 3D. Tour office suites, meeting rooms and waterfront cafés with interactive floor plans in English and Arabic.'
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: name,
  description,
  openGraph: { title: name, description, images: ['/rooms/overview.webp'] },
  twitter: { card: 'summary_large_image', title: name, description, images: ['/rooms/overview.webp'] },
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={[
        title.variable,
        ui.variable,
        arabic.variable,
        arabicTitle.variable,
        galleryDisplay.variable,
        galleryText.variable,
      ].join(' ')}
    >
      <body>{children}</body>
    </html>
  )
}
