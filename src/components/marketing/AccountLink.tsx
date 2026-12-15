import { FolderKanban, LayoutDashboard, LogOut } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { cache, Suspense } from 'react'
import { logout } from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'
import { isStaff } from '@/lib/portal/db'
import { HeaderMenu } from './HeaderMenu'
import { localePath } from './site'

/**
 * The header's account controls. Server only (they read the session), so the layout passes them
 * into SiteHeader rather than site.tsx importing them.
 *
 * - Visitors: a Log in button.
 * - Signed in: a 3-line menu at the top right with the account (name, email), My projects (or the
 *   team dashboard for staff) and Log out. On a phone those go inside the existing 3-line menu.
 */

/** The signed-in user, read once per request however many header parts ask. Null without a database. */
export const sessionUser = cache(async () => {
  try {
    return await currentUser()
  } catch {
    return null
  }
})

async function LoginLink() {
  const [t, locale] = await Promise.all([getTranslations('nav'), getLocale()])
  return (
    <a
      href={localePath(locale, '/login')}
      className="border-fg/25 text-fg hover:bg-fg hover:text-vz-bg focus-visible:outline-fg inline-flex min-h-10 items-center rounded-full border px-5 text-sm font-medium tracking-wide whitespace-nowrap transition-colors duration-200"
    >
      {t('login')}
    </a>
  )
}

/** Who is signed in, with My projects and Log out: the body of the account menu. */
async function AccountPanel() {
  const [t, locale, user] = await Promise.all([getTranslations('nav'), getLocale(), sessionUser()])
  if (!user) return null
  const staff = isStaff(user)
  const row = 'hover:bg-fg/5 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-start transition'
  return (
    <div>
      <p className="text-fg/60 px-3 pt-2 text-xs font-semibold tracking-[0.12em] uppercase">
        {t('account.title')}
      </p>
      <div className="flex items-center gap-3 px-3 py-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#2e5bff,#8b5cf6)] font-semibold text-white"
        >
          {user.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-medium">{user.name}</span>
          <span className="text-fg/65 block truncate text-xs">{user.email}</span>
        </span>
      </div>
      <div className="border-fg/10 border-t pt-2">
        <a href={localePath(locale, staff ? '/dashboard' : '/portal')} className={row}>
          {staff ? (
            <LayoutDashboard className="size-4" aria-hidden="true" />
          ) : (
            <FolderKanban className="size-4" aria-hidden="true" />
          )}
          {staff ? t('account.dashboard') : t('account.projects')}
        </a>
        <form action={logout}>
          <button type="submit" className={`${row} hover:text-vz-danger`}>
            <LogOut className="size-4 rtl:-scale-x-100" aria-hidden="true" />
            {t('account.logout')}
          </button>
        </form>
      </div>
    </div>
  )
}

/** Laptop: Log in, or the 3-line account menu. */
async function BarAccount() {
  const [t, user] = await Promise.all([getTranslations('nav'), sessionUser()])
  if (!user) return <LoginLink />
  return (
    <HeaderMenu label={t('account.menu')}>
      <AccountPanel />
    </HeaderMenu>
  )
}

/** Phone, next to the 3-line menu: Log in for visitors; nothing once signed in (it is inside the menu). */
async function MobileAccount() {
  return (await sessionUser()) ? null : <LoginLink />
}

/** Phone, inside the 3-line menu: the account section once signed in. */
async function MenuAccount() {
  if (!(await sessionUser())) return null
  return (
    <div className="border-fg/10 mt-2 border-t pt-1">
      <AccountPanel />
    </div>
  )
}

export function AccountLink({ variant = 'bar' }: { variant?: 'bar' | 'mobile' | 'menu' }) {
  // The session is read per request, so these stream in after the page.
  if (variant === 'menu')
    return (
      <Suspense fallback={null}>
        <MenuAccount />
      </Suspense>
    )
  return (
    <Suspense fallback={<span className="inline-block size-10" aria-hidden="true" />}>
      {variant === 'bar' ? <BarAccount /> : <MobileAccount />}
    </Suspense>
  )
}

/** "Welcome, name" at the top of the home page for a signed-in visitor. */
export function Welcome() {
  return (
    <Suspense fallback={null}>
      <WelcomeLine />
    </Suspense>
  )
}

async function WelcomeLine() {
  const [t, locale, user] = await Promise.all([getTranslations('nav'), getLocale(), sessionUser()])
  if (!user) return null
  const staff = isStaff(user)
  return (
    <div className="mx-auto max-w-6xl px-5 pt-8">
      <div className="border-fg/10 bg-fg/[0.03] flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-4">
        <p className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#2e5bff,#8b5cf6)] font-semibold text-white"
          >
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="text-lg font-medium md:text-xl">{t('account.welcome', { name: user.name })}</span>
        </p>
        <a
          href={localePath(locale, staff ? '/dashboard' : '/portal')}
          className="text-fg/70 hover:text-fg text-sm underline underline-offset-4"
        >
          {staff ? t('account.dashboard') : t('account.projects')}
        </a>
      </div>
    </div>
  )
}
