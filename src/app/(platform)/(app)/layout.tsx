import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { FONTS } from '@/components/marketing/fonts'
import { localePath } from '@/components/marketing/site'
import { THEME_SCRIPT } from '@/components/marketing/ThemeToggle'
import { DashboardSidebar, type SidebarItem } from '@/components/portal/DashboardSidebar'
import { currentUser } from '@/lib/portal/auth'
import { db, isStaff } from '@/lib/portal/db'

/**
 * Frame of the team dashboard: an app of its own, without the website's menu and footer.
 * A glass side bar on the left, the same colours and glow as the site.
 */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const [t, locale, user] = await Promise.all([getTranslations('portal'), getLocale(), currentUser()])
  // Everyone else is sent away by the page itself (log in, or not found).
  const staff = user && isStaff(user)
  const isAdmin = user?.role === 'admin'
  let badges: { tasks?: number; requests?: number } = {}
  if (staff) {
    const sql = await db()
    // Your own open tasks, and (for the admin) requests nobody has answered.
    ;[badges] = (await sql`
      select (select count(*)::int from tasks where assignee_id = ${user.id} and status <> 'done') as tasks,
        case when ${isAdmin} then (select count(*)::int from projects where status = 'requested') else 0 end as requests`) as {
      tasks: number
      requests: number
    }[]
  }
  const items: SidebarItem[] = [
    { key: 'overview', href: localePath(locale, '/dashboard'), label: t('team.nav.overview') },
    { key: 'tasks', href: localePath(locale, '/dashboard/tasks'), label: t('team.nav.tasks') },
    ...(isAdmin
      ? ([
          { key: 'requests', href: localePath(locale, '/dashboard/requests'), label: t('team.nav.requests') },
          { key: 'showcase', href: localePath(locale, '/dashboard/showcase'), label: t('team.nav.showcase') },
          { key: 'admin', href: localePath(locale, '/dashboard/admin'), label: t('team.nav.admin') },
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
            badges={badges}
            user={{ name: user.name, role: t(`team.role.${user.role}`) }}
            siteHref={localePath(locale, '/')}
            labels={{ nav: t('team.nav.label'), site: t('team.nav.site'), logout: t('home.logout') }}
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
