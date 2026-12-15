'use client'

import {
  ArrowUpRight,
  ImagePlus,
  Inbox,
  LayoutDashboard,
  LogOut,
  MessagesSquare,
  ShieldCheck,
} from 'lucide-react'
import { usePathname } from 'next/navigation'
import { Logo } from '@/components/brand/Logo'
import { logout } from '@/lib/portal/actions'

const ICONS = {
  overview: LayoutDashboard,
  requests: Inbox,
  messages: MessagesSquare,
  showcase: ImagePlus,
  admin: ShieldCheck,
} as const

export type SidebarItem = { key: keyof typeof ICONS; href: string; label: string }

/**
 * The team dashboard's glass side bar: on a laptop a column on the left with icons and names,
 * on a tablet icons only, on a phone a bar across the top.
 */
export function DashboardSidebar({
  items,
  badges,
  user,
  siteHref,
  labels,
  settings,
}: {
  items: SidebarItem[]
  /** Counts shown on an item: requests waiting for an answer, messages waiting for a reply. */
  badges: Partial<Record<SidebarItem['key'], number>>
  user: { name: string; role: string }
  siteHref: string
  labels: { nav: string; site: string; logout: string }
  /** Language and theme switches, rendered by the server. */
  settings: React.ReactNode
}) {
  const path = usePathname().replace(/^\/ar(?=\/|$)/, '') || '/'
  const isActive = (href: string) => {
    const target = href.replace(/^\/ar(?=\/|$)/, '') || '/'
    return target === '/dashboard' ? path === '/dashboard' : path === target || path.startsWith(`${target}/`)
  }
  const item =
    'relative flex items-center gap-3 rounded-xl text-sm font-medium transition outline-offset-2 md:justify-center lg:justify-start'

  return (
    <aside className="vz-glass sticky top-0 z-30 flex items-center gap-2 rounded-none border-x-0 border-t-0 px-3 py-2 md:top-4 md:m-4 md:h-[calc(100dvh-2rem)] md:w-20 md:flex-col md:items-stretch md:rounded-3xl md:border md:px-3 md:py-5 lg:w-64 lg:px-4">
      <a
        href={siteHref}
        className="flex shrink-0 items-center gap-2 rounded-lg px-1 md:justify-center md:pb-4 lg:justify-start lg:px-2"
      >
        <Logo className="text-fg" size={28} markOnly />
        <span className="hidden text-lg font-semibold lg:inline">Vizo</span>
      </a>

      <nav aria-label={labels.nav} className="min-w-0 flex-1 md:flex-none">
        <ul className="flex gap-1 overflow-x-auto md:flex-col md:gap-2 md:overflow-visible">
          {items.map(({ key, href, label }) => {
            const Icon = ICONS[key]
            const current = isActive(href)
            const badge = badges[key] ?? 0
            return (
              <li key={key}>
                <a
                  href={href}
                  title={label}
                  aria-current={current ? 'page' : undefined}
                  className={`${item} px-3 py-2.5 ${
                    current ? 'bg-fg text-vz-bg shadow-lg' : 'text-fg/75 hover:bg-fg/10 hover:text-fg'
                  }`}
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  <span className="sr-only whitespace-nowrap lg:not-sr-only">{label}</span>
                  {badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[0.7rem] leading-none tabular-nums md:absolute md:-end-1 md:-top-1 lg:static lg:ms-auto ${
                        current ? 'bg-vz-bg/20' : 'bg-[linear-gradient(135deg,#2e5bff,#8b5cf6)] text-white'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </a>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="flex shrink-0 items-center gap-1 md:mt-auto md:flex-col md:items-stretch md:gap-2">
        <div className="hidden items-center justify-center gap-3 pb-2 lg:flex">{settings}</div>
        <a
          href={siteHref}
          title={labels.site}
          className={`${item} text-fg/75 hover:bg-fg/10 hover:text-fg hidden px-3 py-2.5 md:flex`}
        >
          <ArrowUpRight className="size-5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
          <span className="md:sr-only lg:not-sr-only">{labels.site}</span>
        </a>
        <div className="border-fg/10 hidden items-center gap-3 border-t px-2 pt-4 lg:flex">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#2e5bff,#8b5cf6)] text-sm font-semibold text-white"
          >
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{user.name}</span>
            <span className="text-fg/60 block text-xs">{user.role}</span>
          </span>
        </div>
        <form action={logout}>
          <button
            type="submit"
            title={labels.logout}
            className={`${item} text-fg/75 hover:text-vz-danger hover:bg-fg/10 w-full px-3 py-2.5`}
          >
            <LogOut className="size-5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
            <span className="sr-only lg:not-sr-only">{labels.logout}</span>
          </button>
        </form>
      </div>
    </aside>
  )
}
