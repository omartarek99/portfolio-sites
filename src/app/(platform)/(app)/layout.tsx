import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { FONTS } from '@/components/marketing/fonts'
import { LangLink } from '@/components/marketing/LangLink'
import { localePath } from '@/components/marketing/site'
import { THEME_SCRIPT, ThemeToggle } from '@/components/marketing/ThemeToggle'
import { DashboardSidebar, type SidebarItem } from '@/components/portal/DashboardSidebar'
import { currentUser } from '@/lib/portal/auth'
import { db, isStaff } from '@/lib/portal/db'

/**
 * Frame of the team dashboard: an app of its own, without the website's menu and footer.
 * A glass side bar on the left, the same colours and glow as the site.
 */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const [t, nav, locale, user] = await Promise.all([
    getTranslations('portal'),
    getTranslations('nav'),
    getLocale(),
    currentUser(),
  ])
  // Everyone else is sent away by the page itself (log in, or not found).
  const staff = user && isStaff(user)
  const isAdmin = user?.role === 'admin'
  let waiting = 0
  if (isAdmin) {
    const sql = await db()
    ;[{ waiting }] =
      (await sql`select count(*)::int as waiting from projects where status = 'requested'`) as {
        waiting: number
      }[]
  }
  const items: SidebarItem[] = [
    { key: 'overview', href: localePath(locale, '/dashboard'), label: t('team.nav.overview') },
    ...(isAdmin
      ? ([
          { key: 'requests', href: localePath(locale, '/dashboard/requests'), label: t('team.nav.requests') },
          { key: 'showcase', href: localePath(locale, '/dashboard/showcase'), label: t('team.nav.showcase') },
        ] as SidebarItem[])
      : []),
  ]

  return (
    <div className={`${FONTS} vz vz-app bg-vz-bg text-fg min-h-screen antialiased`}>
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      {staff ? (
        <div className="md:flex">
          <DashboardSidebar
            items={items}
            waiting={waiting}
            user={{ name: user.name, role: t(`team.role.${user.role}`) }}
            siteHref={localePath(locale, '/')}
            labels={{ nav: t('team.nav.label'), site: t('team.nav.site'), logout: t('home.logout') }}
            settings={
              <>
                <LangLink to={locale === 'ar' ? 'en' : 'ar'} label={nav('language')} />
                <ThemeToggle labels={{ light: nav('theme.light'), dark: nav('theme.dark') }} />
              </>
            }
          />
          <main id="main" className="min-w-0 flex-1 px-4 py-6 md:px-6 md:py-8 lg:px-10">
            {children}
          </main>
        </div>
      ) : (
        <main id="main">{children}</main>
      )}
    </div>
  )
}
