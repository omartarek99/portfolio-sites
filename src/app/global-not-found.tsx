import type { Metadata } from 'next'
import { Space_Grotesk } from 'next/font/google'
import { APP_NAME } from '@/lib/config'
import './globals.css'

/**
 * 404 for URLs that match no route at all. The app has several root layouts
 * (platform, user sites, editor canvas), so this page brings its own document.
 *
 * It is one static page and cannot see which language the visitor was using, so it says
 * everything in English and in Arabic, each block marked with its own language and direction.
 */
const font = Space_Grotesk({ subsets: ['latin'], variable: '--font-platform', display: 'swap' })

export const metadata: Metadata = {
  title: `Page not found — ${APP_NAME}`,
  robots: { index: false },
}

const button =
  'rounded-btn bg-ink inline-flex items-center px-[35px] py-5 text-[1.25rem] leading-7 text-white'

export default function GlobalNotFound() {
  return (
    <html lang="en" className={font.variable}>
      <body className="platform text-ink bg-white antialiased">
        <main className="mx-auto flex min-h-screen max-w-xl flex-col items-start justify-center gap-10 px-6 py-12">
          <section className="flex flex-col items-start gap-6">
            <p className="text-display-m md:text-display font-medium">
              <span className="label-lime">404</span>
            </p>
            <h1 className="text-h3 font-medium">Page not found</h1>
            <p className="text-body text-ink-muted">
              The page you are looking for does not exist or has moved.
            </p>
            <a href="/" className={button}>
              Back to home
            </a>
          </section>

          <section
            lang="ar"
            dir="rtl"
            className="flex w-full flex-col items-start gap-4 border-t border-black/10 pt-8"
          >
            <h2 className="text-h3 font-medium">الصفحة غير موجودة</h2>
            <p className="text-body text-ink-muted">الصفحة التي تبحث عنها غير موجودة أو تم نقلها.</p>
            <a href="/ar" className={button}>
              العودة إلى الرئيسية
            </a>
          </section>
        </main>
      </body>
    </html>
  )
}
