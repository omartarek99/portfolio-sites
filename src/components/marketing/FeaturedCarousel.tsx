'use client'

import useEmblaCarousel from 'embla-carousel-react'
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { btn } from './site'

type Project = { key: string; url: string; image: string; name: string; body: string; visit: string }

/**
 * Front-view carousel: the selected card faces the viewer, its neighbours turn
 * away and shrink behind it. Embla handles drag, snapping and looping.
 */
export function FeaturedCarousel({
  projects,
  dir,
  labels,
}: {
  projects: Project[]
  dir: 'ltr' | 'rtl'
  labels: { previous: string; next: string }
}) {
  const [viewportRef, embla] = useEmblaCarousel({ direction: dir, loop: true, align: 'center' })
  const [selected, setSelected] = useState(0)

  useEffect(() => {
    if (!embla) return
    const sync = () => setSelected(embla.selectedScrollSnap())
    embla.on('select', sync)
    return () => {
      embla.off('select', sync)
    }
  }, [embla])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    if ((event.key === 'ArrowRight') !== (dir === 'rtl')) embla?.scrollNext()
    else embla?.scrollPrev()
  }

  const n = projects.length
  const arrow =
    'absolute top-[30%] z-10 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/75 md:top-1/2'

  return (
    <div role="region" aria-roledescription="carousel" onKeyDown={onKeyDown} className="relative">
      <div ref={viewportRef} className="overflow-hidden py-6 [perspective:1400px]">
        <div className="flex touch-pan-y">
          {projects.map((project, i) => {
            // Signed distance from the selected card, wrapped for the loop.
            let offset = (i - selected + n) % n
            if (offset > n / 2) offset -= n
            const front = offset === 0
            const side = Math.sign(offset) * (dir === 'rtl' ? -1 : 1)
            return (
              <div
                key={project.key}
                role="group"
                aria-roledescription="slide"
                aria-label={project.name}
                aria-hidden={!front || undefined}
                inert={!front}
                className="min-w-0 shrink-0 grow-0 basis-[82%] px-2 md:basis-[58%] md:px-4"
              >
                <article
                  style={{
                    transform: front ? 'none' : `rotateY(${side * -28}deg) scale(0.86)`,
                    transformOrigin: side > 0 ? 'left center' : 'right center',
                  }}
                  className={`border-fg/10 bg-vz-bg overflow-hidden rounded-3xl border shadow-2xl shadow-black/20 transition duration-500 ease-out motion-reduce:transition-none ${
                    front ? '' : 'opacity-45'
                  }`}
                >
                  <a href={project.url} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true" className="group block overflow-hidden">
                    <img
                      src={project.image}
                      alt=""
                      width={1440}
                      height={900}
                      draggable={false}
                      loading={Math.abs(offset) <= 1 ? 'eager' : 'lazy'}
                      className="aspect-[16/10] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                    />
                  </a>
                  <div className="flex flex-col gap-3 p-6 md:p-8">
                    <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">{project.name}</h2>
                    <p className="text-fg/70 text-pretty">{project.body}</p>
                    <a
                      href={project.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${project.visit}: ${project.name}`}
                      className={`${btn.primary} self-start`}
                    >
                      {project.visit}
                      <ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                    </a>
                  </div>
                </article>
              </div>
            )
          })}
        </div>
      </div>

      <button type="button" onClick={() => embla?.scrollPrev()} aria-label={labels.previous} className={`${arrow} start-2 md:start-[14%]`}>
        <ChevronLeft className="size-5 rtl:-scale-x-100" aria-hidden="true" />
      </button>
      <button type="button" onClick={() => embla?.scrollNext()} aria-label={labels.next} className={`${arrow} end-2 md:end-[14%]`}>
        <ChevronRight className="size-5 rtl:-scale-x-100" aria-hidden="true" />
      </button>

      <div className="mt-2 flex justify-center gap-2">
        {projects.map((project, i) => (
          <button
            key={project.key}
            type="button"
            onClick={() => embla?.scrollTo(i)}
            aria-label={project.name}
            aria-current={i === selected || undefined}
            className={`h-2 rounded-full transition-all ${i === selected ? 'bg-fg w-6' : 'bg-fg/25 hover:bg-fg/50 w-2'}`}
          />
        ))}
      </div>
    </div>
  )
}
