'use client'

import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'

type Slide = { src: string; thumb: string; alt: string }

/**
 * Presentation slider: one slide at a time (swipe, arrows, keyboard), a counter,
 * and a thumbnail strip to jump to any slide. Embla handles drag and snapping.
 */
export function DeckSlider({
  slides,
  dir,
  labels,
}: {
  slides: Slide[]
  dir: 'ltr' | 'rtl'
  labels: { region: string; previous: string; next: string; goTo: string[] }
}) {
  const [viewportRef, main] = useEmblaCarousel({ direction: dir })
  const [thumbsRef, thumbs] = useEmblaCarousel({ direction: dir, dragFree: true, containScroll: 'keepSnaps' })
  const [selected, setSelected] = useState(0)
  const [visited, setVisited] = useState<number[]>([0])

  // Nothing downloads until the deck is about to be seen; then the slide on show and its
  // neighbours, widening as the visitor moves. The browser's own lazy loading is not enough
  // here: it also fetches slides that are merely off to the side of the viewport.
  const root = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = root.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') {
      const id = setTimeout(() => setNear(true), 0)
      return () => clearTimeout(id)
    }
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true)
          watcher.disconnect()
        }
      },
      { rootMargin: '400px' },
    )
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])
  // Every slide visited so far plus the one either side of it, once the deck is near.
  const wanted = useMemo(
    () => (near ? new Set(visited.flatMap((i) => [i - 1, i, i + 1])) : new Set<number>()),
    [near, visited],
  )

  useEffect(() => {
    if (!main) return
    const sync = () => {
      const index = main.selectedScrollSnap()
      setSelected(index)
      setVisited((seen) => (seen.includes(index) ? seen : [...seen, index]))
      thumbs?.scrollTo(index)
    }
    main.on('select', sync)
    return () => {
      main.off('select', sync)
    }
  }, [main, thumbs])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    // In RTL the next slide sits to the left.
    if ((event.key === 'ArrowRight') !== (dir === 'rtl')) main?.scrollNext()
    else main?.scrollPrev()
  }

  const arrow =
    'absolute top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/75 disabled:pointer-events-none disabled:opacity-0'

  return (
    <div ref={root} role="region" aria-roledescription="carousel" aria-label={labels.region} onKeyDown={onKeyDown}>
      <div className="relative">
        <div ref={viewportRef} className="overflow-hidden rounded-xl border border-fg/10 bg-white">
          <div className="flex">
            {slides.map((slide, i) => (
              <div key={slide.src} role="group" aria-roledescription="slide" aria-label={slide.alt} className="min-w-0 shrink-0 grow-0 basis-full">
                {wanted.has(i) ? (
                  <img
                    src={slide.src}
                    alt={slide.alt}
                    width={1600}
                    height={900}
                    draggable={false}
                    className="aspect-video w-full object-cover"
                  />
                ) : (
                  <div aria-hidden="true" className="aspect-video w-full" />
                )}
              </div>
            ))}
          </div>
        </div>
        <button type="button" onClick={() => main?.scrollPrev()} disabled={selected === 0} aria-label={labels.previous} className={`${arrow} start-3`}>
          <ChevronLeft className="size-5 rtl:-scale-x-100" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => main?.scrollNext()}
          disabled={selected === slides.length - 1}
          aria-label={labels.next}
          className={`${arrow} end-3`}
        >
          <ChevronRight className="size-5 rtl:-scale-x-100" aria-hidden="true" />
        </button>
        <span aria-live="polite" className="absolute bottom-3 end-3 rounded-full bg-black/55 px-2.5 py-1 text-xs text-white tabular-nums">
          {selected + 1} / {slides.length}
        </span>
      </div>

      <div ref={thumbsRef} className="mt-3 overflow-hidden">
        <div className="flex gap-2">
          {slides.map((slide, i) => (
            <button
              key={slide.src}
              type="button"
              onClick={() => main?.scrollTo(i)}
              aria-label={labels.goTo[i]}
              aria-current={i === selected || undefined}
              className={`min-w-0 shrink-0 grow-0 basis-1/4 overflow-hidden rounded-lg border-2 transition sm:basis-[14%] ${
                i === selected ? 'border-vz-accent' : 'border-transparent opacity-60 hover:opacity-100'
              }`}
            >
              {near ? (
                <img src={slide.thumb} alt="" width={320} height={180} draggable={false} className="aspect-video w-full bg-white object-cover" />
              ) : (
                <div aria-hidden="true" className="aspect-video w-full bg-white" />
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
