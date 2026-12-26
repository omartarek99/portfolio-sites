'use client'

import useEmblaCarousel from 'embla-carousel-react'
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { btn } from './site'
import { WorkCover, type Cover } from './WorkCover'

/** How long a card stays in front before the carousel moves on by itself. */
const REST_MS = 4500

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)')
function onMotionChange(change: () => void) {
  const media = reducedMotion()
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}

/** A card: a website (image, link) or any other piece of work shown by `media` (a video, a deck). */
export type Project = {
  key: string
  name: string
  body?: string
  url?: string
  image?: string
  /** Several pictures instead of `image`. */
  cover?: Cover
  visit?: string
  media?: ReactNode
}

/**
 * Front-view carousel: the selected card faces the viewer, its neighbours turn
 * away and shrink behind it. Embla handles drag, snapping and looping; a sideways trackpad
 * scroll moves one card. With `autoplay` it also moves on by itself while nobody is using it:
 * it waits during a hover, a drag or keyboard focus, off screen and in a hidden tab, has a pause
 * button, and stays still for visitors who ask for less motion.
 */
export function FeaturedCarousel({
  projects,
  dir,
  labels,
  autoplay,
  as: Heading = 'h2',
}: {
  projects: Project[]
  dir: 'ltr' | 'rtl'
  labels: { previous: string; next: string }
  /** Turns the automatic movement on; the two names of its button. */
  autoplay?: { pause: string; play: string }
  /** The level of the card titles. */
  as?: 'h2' | 'h3'
}) {
  const many = projects.length > 1
  // A lone card must not be draggable: the drag belongs to what is inside it (a video, a slider).
  const [viewportRef, embla] = useEmblaCarousel({
    direction: dir,
    loop: many,
    align: 'center',
    watchDrag: many,
    // Longer than Embla's 25, so a card that moves by itself glides instead of snapping.
    duration: autoplay ? 42 : 25,
  })
  const root = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState(0)
  // Covers load as the carousel comes near, not with the page.
  const [near, setNear] = useState(false)

  useEffect(() => {
    if (!root.current) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: '400px' })
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!embla) return
    const sync = () => setSelected(embla.selectedScrollSnap())
    embla.on('select', sync)
    return () => {
      embla.off('select', sync)
    }
  }, [embla])

  const reduced = useSyncExternalStore(onMotionChange, () => reducedMotion().matches, () => true)
  const [choice, setChoice] = useState<boolean | null>(null)
  const playing = Boolean(autoplay) && (choice ?? !reduced)

  useEffect(() => {
    const el = root.current
    if (!embla || !el || !playing) return
    // Everything that keeps the carousel waiting right now.
    const held = new Set<string>(['offscreen'])
    let timer = 0
    const rest = () => {
      window.clearTimeout(timer)
      if (held.size === 0) timer = window.setTimeout(() => embla.scrollNext(), REST_MS)
    }
    const hold = (why: string) => (held.add(why), rest())
    const release = (why: string) => (held.delete(why), rest())

    const enter = (e: PointerEvent) => e.pointerType === 'mouse' && hold('hover')
    const leave = () => release('hover')
    // Keyboard focus only: a clicked arrow keeps focus and would hold the carousel for good.
    const focusIn = (e: FocusEvent) => (e.target as Element).matches(':focus-visible') && hold('focus')
    const focusOut = () => release('focus')
    const down = () => hold('drag')
    const up = () => release('drag')
    const tab = () => (document.hidden ? hold('tab') : release('tab'))
    const seen = new IntersectionObserver(([entry]) => (entry.isIntersecting ? release : hold)('offscreen'), {
      threshold: 0.4,
    })

    seen.observe(el)
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('focusin', focusIn)
    el.addEventListener('focusout', focusOut)
    document.addEventListener('visibilitychange', tab)
    embla.on('select', rest).on('pointerDown', down).on('pointerUp', up)
    return () => {
      window.clearTimeout(timer)
      seen.disconnect()
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('focusin', focusIn)
      el.removeEventListener('focusout', focusOut)
      document.removeEventListener('visibilitychange', tab)
      embla.off('select', rest).off('pointerDown', down).off('pointerUp', up)
    }
  }, [embla, playing])

  // A sideways trackpad scroll turns one card per gesture; vertical scrolling is never touched.
  useEffect(() => {
    const el = root.current
    if (!embla || !el || !many) return
    let quietAt = 0
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      e.preventDefault()
      const now = performance.now()
      const fresh = now > quietAt
      quietAt = Math.max(quietAt, now + 160) // the tail of a gesture is not a new one
      if (!fresh || Math.abs(e.deltaX) < 4) return
      quietAt = now + 500
      if (e.deltaX > 0 !== (dir === 'rtl')) embla.scrollNext()
      else embla.scrollPrev()
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [embla, many, dir])

  const onKeyDown = (event: KeyboardEvent) => {
    if (!many || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
    event.preventDefault()
    if ((event.key === 'ArrowRight') !== (dir === 'rtl')) embla?.scrollNext()
    else embla?.scrollPrev()
  }

  const n = projects.length
  const arrow =
    'absolute top-[30%] z-10 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur transition hover:bg-black/75 md:top-1/2'

  return (
    <div ref={root} role="region" aria-roledescription="carousel" onKeyDown={onKeyDown} className="relative">
      <div
        ref={viewportRef}
        className={`overflow-hidden py-6 [perspective:1400px] ${many ? 'md:[mask-image:linear-gradient(to_right,transparent,#000_10%,#000_90%,transparent)]' : ''}`}
      >
        <div className="flex touch-pan-y">
          {projects.map((project, i) => {
            // Signed distance from the selected card, wrapped for the loop.
            let offset = (i - selected + n) % n
            if (offset > n / 2) offset -= n
            const front = offset === 0
            const side = Math.sign(offset) * (dir === 'rtl' ? -1 : 1)
            // Work opens in a new tab; a page of this site opens here.
            const away = project.url?.startsWith('/') ? {} : { target: '_blank', rel: 'noopener noreferrer' }
            const Arrow = project.url?.startsWith('/') ? ArrowRight : ArrowUpRight
            return (
              <div
                key={project.key}
                role="group"
                aria-roledescription="slide"
                aria-label={project.name}
                aria-hidden={!front || undefined}
                inert={!front}
                className={`min-w-0 shrink-0 grow-0 ${many ? 'basis-[82%] px-2 md:basis-[58%] md:px-4' : 'basis-full md:basis-[80%]'}`}
              >
                <div
                  style={{
                    transform: front ? 'none' : `rotateY(${side * -28}deg) scale(0.86)`,
                    transformOrigin: side > 0 ? 'left center' : 'right center',
                  }}
                  className={`relative rounded-3xl transition duration-700 ease-out motion-reduce:transition-none ${
                    front ? '' : 'opacity-45'
                  }`}
                >
                <article className="border-fg/10 bg-vz-bg relative overflow-hidden rounded-3xl border shadow-2xl shadow-black/20">
                  {project.media ?? (
                    <a
                      href={project.url}
                      {...away}
                      tabIndex={-1}
                      aria-hidden="true"
                      className="group block overflow-hidden"
                    >
                      {project.cover ? (
                        <WorkCover cover={project.cover} ready={near && Math.abs(offset) <= 1} />
                      ) : (
                        <img
                          src={project.image}
                          alt=""
                          width={1440}
                          height={900}
                          draggable={false}
                          loading={Math.abs(offset) <= 1 ? 'eager' : 'lazy'}
                          className="aspect-[16/10] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                        />
                      )}
                    </a>
                  )}
                  <div className="flex flex-col gap-3 p-6 md:p-8">
                    <Heading className="text-2xl font-semibold tracking-tight md:text-3xl">{project.name}</Heading>
                    {project.body && <p className="text-fg/70 text-pretty">{project.body}</p>}
                    {project.url && (
                      <a
                        href={project.url}
                        {...away}
                        aria-label={`${project.visit}: ${project.name}`}
                        className={`${btn.primary} self-start`}
                      >
                        {project.visit}
                        <Arrow className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </article>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {many && (
        <>
          <button
            type="button"
            onClick={() => embla?.scrollPrev()}
            aria-label={labels.previous}
            className={`${arrow} start-2 md:start-[14%]`}
          >
            <ChevronLeft className="size-5 rtl:-scale-x-100" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => embla?.scrollNext()}
            aria-label={labels.next}
            className={`${arrow} end-2 md:end-[14%]`}
          >
            <ChevronRight className="size-5 rtl:-scale-x-100" aria-hidden="true" />
          </button>

          <div className="mt-2 flex items-center justify-center gap-2">
            {autoplay && (
              <button
                type="button"
                onClick={() => setChoice(!playing)}
                aria-label={playing ? autoplay.pause : autoplay.play}
                className="border-fg/20 text-fg/75 hover:text-fg hover:border-fg/50 me-3 grid size-9 place-items-center rounded-full border transition"
              >
                {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4 translate-x-px" aria-hidden="true" />}
              </button>
            )}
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
        </>
      )}
    </div>
  )
}
