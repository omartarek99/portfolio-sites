import { Desert } from './Desert'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** The home page's chapters, in order. Each is a <section id> the scroll rail links to. */
export const CHAPTERS = ['intro', 'manifesto', 'crafts', 'proof', 'work', 'process', 'pricing', 'close'] as const
export type ChapterId = (typeof CHAPTERS)[number]

/** "03 / 08" style numbers. */
export const pad = (n: number) => String(n).padStart(2, '0')

/** Big display type: slanted uppercase Anton (Almarai in Arabic), with the theme's title gradient. */
export const display =
  'vz-title from-(--vz-title-start) to-(--vz-title-end) bg-linear-to-b bg-clip-text text-transparent'

/** Small rounded label above each chapter's title. */
export function Eyebrow({ index, children, className }: { index: number; children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        'border-fg/15 bg-fg/[0.04] inline-flex items-center gap-3 rounded-full border px-5 py-2.5 text-sm tracking-wide uppercase',
        className,
      )}
    >
      <span className="text-fg/45 font-mono">{pad(index)}</span>
      {children}
    </p>
  )
}

/** The purple desert behind the hero and the closing scene, with film grain and a vignette. */
export function Mesh() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="vz-mesh">
        <Desert />
      </div>
      <div className="vz-vignette" />
      {/* Melts the scene into the page so the next chapter has no hard edge. */}
      <div className="from-vz-bg absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t to-transparent" />
      <div className="vz-grain" />
    </div>
  )
}
