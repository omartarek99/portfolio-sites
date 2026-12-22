'use client'

import { useEffect, useState } from 'react'
import { pad } from './parts'

/**
 * Wide screens: a thin rail (from 1280px) on the end edge with one dot per chapter (each a link, its name shown
 * on hover or focus), a line that fills as the page scrolls (CSS, .vz-rail-fill), and a
 * "03 / 08" counter in the bottom corner.
 */
export function ScrollRail({ label, chapters }: { label: string; chapters: { id: string; label: string }[] }) {
  const [active, setActive] = useState(0)

  useEffect(() => {
    const sections = chapters.map((c) => document.getElementById(c.id)).filter((el) => el !== null)
    // A chapter is current while it crosses the middle of the screen.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(sections.indexOf(entry.target as HTMLElement))
        }
      },
      { rootMargin: '-50% 0px -50% 0px' },
    )
    for (const el of sections) observer.observe(el)
    return () => observer.disconnect()
  }, [chapters])

  return (
    <>
      <nav aria-label={label} className="fixed inset-y-0 end-5 z-30 hidden items-center xl:flex">
        <div className="relative flex flex-col gap-1 py-1">
          <span aria-hidden="true" className="bg-fg/15 absolute inset-y-0 left-1/2 w-px -translate-x-1/2">
            <span className="vz-rail-fill bg-fg block size-full origin-top" />
          </span>
          {chapters.map((chapter, i) => (
            <a
              key={chapter.id}
              href={`#${chapter.id}`}
              aria-current={i === active ? 'step' : undefined}
              className="group relative grid size-6 place-items-center"
            >
              <span
                className={`block rounded-full transition-all ${i === active ? 'bg-fg size-3' : 'bg-vz-bg border-fg/40 size-2 border'}`}
              />
              <span className="bg-fg text-vz-bg pointer-events-none absolute end-8 rounded-full px-3 py-1 text-xs whitespace-nowrap opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                {chapter.label}
              </span>
            </a>
          ))}
        </div>
      </nav>
      <p aria-hidden="true" className="text-fg/60 fixed start-6 bottom-6 z-30 hidden text-xs uppercase lg:block">
        <span className="font-mono tracking-widest"><span className="text-fg">{pad(active + 1)}</span> / {pad(chapters.length)}</span> · {chapters[active]?.label}
      </p>
    </>
  )
}
