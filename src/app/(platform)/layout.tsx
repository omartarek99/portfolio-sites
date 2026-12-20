import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Readex_Pro, Space_Grotesk } from 'next/font/google'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages } from 'next-intl/server'
import type { ReactNode } from 'react'
import { APP_NAME, APP_URL } from '@/lib/config'
import { dirOf, type Locale } from '@/schemas/fields'
import '../globals.css'

/**
 * Root layout of the PLATFORM: marketing site, auth, dashboard, editor, team
 * workspace, admin and dev tools.
 *
 * `instant = false` opts the whole platform out of static-shell validation:
 * these routes read the session and the locale cookie and render per request,
 * exactly like a classic server-rendered app. (Public user sites live under
 * `(sites)` and are fully static.)
 */
export const instant = false

const platformFont = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-platform',
  display: 'swap',
})

// Covers Arabic glyphs when the interface is in Arabic.
const platformArabicFont = Readex_Pro({
  subsets: ['arabic'],
  variable: '--font-platform-ar',
  display: 'swap',
  preload: false,
})

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: { default: APP_NAME, template: `%s — ${APP_NAME}` },
  description: `${APP_NAME} creates professional, beautifully designed websites, videos and presentations that load fast and get results.`,
  applicationName: APP_NAME,
  // Large share previews; the image is opengraph-image.png / twitter-image.png next to this file.
  twitter: { card: 'summary_large_image' },
}

export const viewport: Viewport = {
  themeColor: '#191a23',
  width: 'device-width',
  initialScale: 1,
}

export default async function PlatformLayout({ children }: { children: ReactNode }) {
  const locale = (await getLocale()) as Locale
  // Only the client components' text is sent to the browser (the sign-in forms, the account page and
  // the error page). Sending every message was about 100 KB of every page.
  const portal = (await getMessages()).portal as Record<string, unknown>
  const clientMessages = {
    portal: Object.fromEntries(['auth', 'login', 'register', 'err', 'account', 'failed'].map((key) => [key, portal[key]])),
  }
  return (
    <html suppressHydrationWarning lang={locale} dir={dirOf(locale)} className={`${platformFont.variable} ${platformArabicFont.variable} h-full`}>
      <body className="platform min-h-full bg-white text-ink antialiased">
        <NextIntlClientProvider messages={clientMessages}>{children}</NextIntlClientProvider>
        <Analytics />
      </body>
    </html>
  )
}
