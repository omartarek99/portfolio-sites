import type { ReactNode } from 'react'
import type { RequestStatus } from '@/lib/portal/request'

/** Chip colours for a customer request's status. */
export const statusTone: Record<RequestStatus, string> = {
  requested: 'border-amber-400/40 text-amber-500',
  active: 'border-emerald-400/40 text-emerald-500',
  declined: 'border-fg/15 text-fg/60',
}

/** The title card at the top of each dashboard page; the side bar (DashboardSidebar) does the navigation. */
export function DashboardTitle({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  /** Actions on the right, if any. */
  children?: ReactNode
}) {
  return (
    <header className="vz-glass mb-6 flex flex-wrap items-center justify-between gap-4 p-6">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
        <p className="text-fg/65 mt-1 text-sm">{subtitle}</p>
      </div>
      {children}
    </header>
  )
}
