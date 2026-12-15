import { LogIn } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { hasSession } from '@/lib/portal/auth'
import { localePath } from './site'

/**
 * The header's Log in button, shown only to visitors who are not signed in. Server only (it reads the
 * session cookie), so the layout passes it into SiteHeader rather than site.tsx importing it.
 */
async function LoginLink() {
  const [t, locale] = await Promise.all([getTranslations('nav'), getLocale()])
  return (
    <a
      href={localePath(locale, '/login')}
      className="bg-fg text-vz-bg hover:bg-fg/85 inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition"
    >
      <LogIn className="size-4 rtl:-scale-x-100" aria-hidden="true" />
      {t('login')}
    </a>
  )
}

async function SessionLink() {
  return (await hasSession()) ? null : <LoginLink />
}

/** The session is read per request, so this streams in after the page; Log in shows meanwhile. */
export function AccountLink() {
  return (
    <Suspense fallback={<LoginLink />}>
      <SessionLink />
    </Suspense>
  )
}
