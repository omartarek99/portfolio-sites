import { LogIn, UserRound } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { hasSession } from '@/lib/portal/auth'
import { localePath } from './site'

/**
 * The header's account button: Log in for visitors, My portal once signed in. Server only (it reads the
 * session cookie), so the layout passes it into SiteHeader rather than site.tsx importing it.
 */
const accountBtn =
  'bg-fg text-vz-bg hover:bg-fg/85 inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition'

async function LoginLink() {
  const [t, locale] = await Promise.all([getTranslations('nav'), getLocale()])
  return (
    <a href={localePath(locale, '/login')} className={accountBtn}>
      <LogIn className="size-4 rtl:-scale-x-100" aria-hidden="true" />
      {t('login')}
    </a>
  )
}

async function SessionLink() {
  if (!(await hasSession())) return <LoginLink />
  const [t, locale] = await Promise.all([getTranslations('nav'), getLocale()])
  return (
    <a href={localePath(locale, '/portal')} className={accountBtn}>
      <UserRound className="size-4" aria-hidden="true" />
      {t('account')}
    </a>
  )
}

/** The session is read per request, so the button streams in after the page; Log in shows meanwhile. */
export function AccountLink() {
  return (
    <Suspense fallback={<LoginLink />}>
      <SessionLink />
    </Suspense>
  )
}
