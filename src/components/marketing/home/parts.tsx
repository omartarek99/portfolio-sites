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

/** Small numbered label above each chapter's title: plain text, no box. */
export function Eyebrow({ index, children, className }: { index: number; children: ReactNode; className?: string }) {
  return (
    <p className={cn('text-fg/70 inline-flex items-center gap-3 text-sm tracking-[0.18em] uppercase', className)}>
      <span className="text-fg/65 font-mono">{pad(index)}</span>
      <span aria-hidden="true" className="bg-fg/30 h-px w-8" />
      {children}
    </p>
  )
}

/** The purple desert behind the hero and the closing scene, with film grain (and a vignette in dark mode). */
export function Mesh() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="vz-mesh">
        <Desert />
      </div>
      <div className="vz-vignette" />
      <div className="vz-grain" />
    </div>
  )
}
