'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

export type WorkCategory = {
  key: 'websites' | 'presentations' | 'videos' | 'invitations' | 'games' | 'menus'
  title: string
  /** "6 projects", or "Coming soon". */
  note: string
  content: ReactNode
}

/** Recent work as a grid of categories: nothing is shown until one is picked. */
export function WorkCategories({ categories }: { categories: WorkCategory[] }) {
  const [open, setOpen] = useState<WorkCategory['key'] | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const current = categories.find((c) => c.key === open)

  // The home page links to one category (/services#work-games): open it and bring it into view.
  useEffect(() => {
    const fromHash = () => {
      const wanted = categories.find((c) => `#work-${c.key}` === window.location.hash)
      if (!wanted) return
      setOpen(wanted.key)
      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start' }))
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [categories])

  // On a phone the work appears below the fold, so bring it into view.
  useEffect(() => {
    if (open) panel.current?.scrollIntoView({ block: 'nearest' })
  }, [open])

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        {categories.map(({ key, title, note }) => (
          <li key={key}>
            <button
              type="button"
              aria-pressed={open === key}
              aria-controls="work-panel"
              onClick={() => setOpen(key)}
              className="border-fg/10 bg-fg/[0.03] hover:border-fg/30 aria-pressed:border-vz-accent aria-pressed:bg-fg/[0.07] flex h-full w-full flex-col items-center justify-center gap-2 rounded-2xl border p-5 text-center transition md:p-8"
            >
              <span className="vz-category text-lg md:text-2xl">{title}</span>
              <span className="text-fg/65 text-xs">{note}</span>
            </button>
          </li>
        ))}
      </ul>
      {/* Keyed, so each category starts its own carousel at the first card. */}
      <div id="work-panel" ref={panel} className="scroll-mt-24">
        {current && (
          <section key={current.key} aria-label={current.title} className="mt-12">
            {current.content}
          </section>
        )}
      </div>
    </>
  )
}
