import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { arrive } from './arrival'
import { enterAt, leaveAt } from './visits'
import { chapterAt, enterTour, frame, itinerary, patch, state, useTour } from './store'

// One short native scroll interval precedes the room path. Its end is a
// resting place for the title, independent of the route's number of stops.
const lead = 160
const revealSeconds = 1.04

export function timeline(reduced: boolean) {
  gsap.registerPlugin(ScrollTrigger)
  const lenis = reduced
    ? null
    : new Lenis({
        autoRaf: false,
        lerp: 0.16,
        smoothWheel: true,
        prevent: (node) => node.hasAttribute('data-lenis-prevent'),
      })
  const clock = (time: number) => lenis?.raf(time * 1000)
  gsap.ticker.add(clock)
  const root = document.documentElement
  const travel = document.getElementById('travel')!
  const main = document.querySelector('main')!
  const endOfTour = () => travel.offsetHeight - innerHeight
  const render = () => {
    const s = state()
    if (s.mode !== 'cinematic') return
    const y = window.scrollY
    const after = gsap.utils.clamp(0, 1, (y - endOfTour()) / innerHeight)
    root.style.setProperty('--scene-alpha', String(1 - after))
    root.style.setProperty('--photo-scale', String(reduced ? 1 : 1.13 - 0.13 * after))
    root.dataset.gallery = after > 0 ? 'true' : 'false'
    if (main.inert !== (after === 1)) main.inert = after === 1
    const p = (frame.progress = gsap.utils.clamp(0, 1, (y - lead) / Math.max(1, endOfTour() - lead)))
    frame.reveal = gsap.utils.clamp(0, 1, y / lead)
    const title = y > 0 && p === 0
    const count = itinerary(s.tower).length
    const chapter = chapterAt(s.tower, p)
    frame.inRoom = chapter === 0 ? 0 : p * count - chapter + 1
    if (chapter !== s.chapter || title !== s.title)
      patch({ chapter, title, hover: null, planRooms: null })
    const u = frame.inRoom
    const instant = reduced || s.render === 'fallback'
    if (s.departure && (p === 0 || p * count >= 0.202)) patch({ departure: null })
    const approach = enterAt(chapter - 1)
    const atWindow = u >= approach && (chapter === count || u <= leaveAt)
    const mix =
      instant || (u >= (chapter === 1 ? 0.045 : 0.08) && (chapter === count || u <= 0.95)) ? 1 : 0
    root.style.setProperty('--caption', String(mix))
    root.style.setProperty('--controls', instant || atWindow ? 'visible' : 'hidden')
    root.style.setProperty('--scrim', String(0.62 + 0.38 * mix))
    root.dataset.flight =
      chapter === 0
        ? title
          ? 'title'
          : 'overview'
        : instant || atWindow
          ? 'inside'
          : u < approach
            ? 'approach'
            : 'leaving'
  }
  const trigger = ScrollTrigger.create({
    trigger: '#travel',
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: render,
    onRefresh: render,
  })
  lenis?.on('scroll', ScrollTrigger.update)
  let auto: gsap.core.Tween | undefined
  let flight: { kill(): void } | undefined
  const jumpToY = (top: number) => {
    if (lenis) lenis.scrollTo(top, { force: true, immediate: true })
    else window.scrollTo(0, top)
    render()
  }
  const jump = (p: number) => jumpToY(lead + p * (endOfTour() - lead))
  let revealing = false
  const stopAuto = () => {
    revealing = false
    flight?.kill()
    if (state().playing) patch({ playing: false })
  }
  const reveal = (forward: boolean) => {
    stopAuto()
    const end = forward ? lead : 0
    if (reduced || window.scrollY > lead || state().render === 'fallback') {
      jumpToY(end)
      return
    }
    revealing = true
    if (forward && !window.scrollY) jumpToY(1)
    flight = arrive(window.scrollY, end, forward ? revealSeconds : 0.68, (top) => {
      jumpToY(top)
      if (top === end) revealing = false
    })
  }
  frame.showTitle = () => reveal(true)
  frame.go = (p, seconds = 0) => {
    stopAuto()
    if (!p) {
      jumpToY(0)
      return
    }
    if (reduced || state().render === 'fallback' || !seconds) {
      jump(p)
      return
    }
    const stops = itinerary(state().tower).length
    if (frame.progress * stops < enterAt(0) && p * stops < 1) {
      flight = arrive(frame.progress, p, seconds, jump)
      return
    }
    const cursor = { p: frame.progress }
    flight = gsap.to(cursor, {
      p,
      duration: seconds,
      ease: 'sine.inOut',
      onUpdate: () => jump(cursor.p),
    })
  }
  function play(on: boolean) {
    auto?.kill()
    if (!on) return
    flight?.kill()
    const playback = { p: frame.progress >= 0.999 ? 0 : frame.progress }
    auto = gsap.to(playback, {
      p: 1,
      duration: (1 - playback.p) * itinerary(state().tower).length * 8,
      ease: 'none',
      onUpdate: () => jump(playback.p),
      onComplete: () => {
        stopAuto()
        if (lenis) lenis.scrollTo(endOfTour() + innerHeight, { duration: 1.6 })
        else jumpToY(endOfTour() + innerHeight)
      },
    })
  }
  const playback = useTour.subscribe((s) => s.playing, play)
  // A GPU failure can switch to stills while the camera is on the approach.
  // Update the caption and floor actions even if the visitor has stopped.
  const renderer = useTour.subscribe((s) => s.render, render)
  const lock = (locked: boolean) => {
    document.body.classList.toggle('locked', locked)
    if (locked) {
      main.inert = false
      flight?.kill()
      lenis?.stop()
    } else lenis?.start()
  }
  const locked = (s: ReturnType<typeof state>) => s.mode !== 'cinematic' || !!s.modal
  const unsubscribe = useTour.subscribe(locked, lock)
  lock(locked(state()))
  let lastWheel = -Infinity
  let gestureStart = -Infinity
  let direction = 0
  const wheel = (e: WheelEvent) => {
    const s = state()
    if (document.querySelector('.photoViewer[open]')) return
    if (s.modal || e.ctrlKey || !e.deltaY) return
    if (s.mode === 'cinematic' && window.scrollY <= lead) {
      const down = e.deltaY > 0
      const elapsed = e.timeStamp - lastWheel
      lastWheel = e.timeStamp
      // Consume trackpad inertia belonging to the initial gesture. A new
      // wheel stroke can continue immediately, even during the reveal.
      const momentum =
        elapsed < 165 && e.timeStamp - gestureStart < 1150 && direction === Math.sign(e.deltaY)
      if (momentum || (!window.scrollY && down) || (window.scrollY > 0 && !down)) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!momentum) {
          gestureStart = e.timeStamp
          direction = Math.sign(e.deltaY)
          reveal(down)
        }
        return
      }
      direction = 0
      if (revealing && down) jumpToY(lead)
    } else direction = 0
    stopAuto()
    // The manual floor directory keeps its own scroll area. Scrolling on the
    // tower model enters the tour, including from a shared tower link.
    if (
      s.mode === 'explore' &&
      !s.modal &&
      !s.indexOpen &&
      e.deltaY > 0 &&
      !e.ctrlKey &&
      !(e.target as Element)?.closest('[data-lenis-prevent],.index,.quick')
    ) {
      e.preventDefault()
      e.stopPropagation()
      enterTour(s.tower)
    }
  }
  // A deliberate one-finger upward swipe on the orbit model starts the same
  // flight. Keep lateral orbits, pinch gestures and the directory independent.
  let start: Touch | null = null
  let firstTouch: number | null = null
  let consumed = false
  const touchStart = (event: TouchEvent) => {
    const s = state()
    if (!s.modal) {
      if (revealing) jumpToY(direction < 0 ? 0 : lead)
      stopAuto()
    }
    consumed = false
    firstTouch =
      !s.modal && s.mode === 'cinematic' && window.scrollY <= lead && event.touches.length === 1
        ? event.touches[0].clientY
        : null
    start =
      s.mode === 'explore' &&
      !s.modal &&
      !s.indexOpen &&
      event.touches.length === 1 &&
      (event.target as Element)?.closest('.world.interactive')
        ? event.touches[0]
        : null
  }
  const touchMove = (event: TouchEvent) => {
    if (firstTouch === null || event.touches.length !== 1 || !event.cancelable) return
    const dy = firstTouch - event.touches[0].clientY
    if (consumed || (window.scrollY === 0 ? dy > 0 : dy < 0)) {
      event.preventDefault()
      if (!consumed) {
        consumed = true
        direction = dy > 0 ? 1 : -1
        reveal(dy > 0)
      }
    } else if (dy !== 0) firstTouch = null
  }
  const touchEnd = (event: TouchEvent) => {
    const first = start
    start = null
    const end = event.changedTouches[0],
      s = state()
    if (
      !first ||
      !end ||
      first.identifier !== end.identifier ||
      s.mode !== 'explore' ||
      s.modal ||
      s.indexOpen
    )
      return
    const dy = first.clientY - end.clientY
    if (dy > 72 && Math.abs(first.clientX - end.clientX) < dy * 0.45) enterTour(s.tower)
  }
  const cancelTouch = () => {
    start = null
  }
  window.addEventListener('wheel', wheel, { capture: true, passive: false })
  window.addEventListener('touchstart', touchStart, { passive: true, capture: true })
  window.addEventListener('touchmove', touchMove, { passive: false, capture: true })
  window.addEventListener('touchend', touchEnd, { passive: true, capture: true })
  window.addEventListener('touchcancel', cancelTouch, { passive: true, capture: true })
  window.addEventListener('scroll', render, { passive: true })
  ScrollTrigger.refresh()
  if (state().chapter && !scrollY && state().mode === 'cinematic') jump(0.01)
  render()
  play(state().playing)
  return () => {
    window.removeEventListener('wheel', wheel, true)
    window.removeEventListener('touchstart', touchStart, true)
    window.removeEventListener('touchmove', touchMove, true)
    window.removeEventListener('touchend', touchEnd, true)
    window.removeEventListener('touchcancel', cancelTouch, true)
    window.removeEventListener('scroll', render)
    auto?.kill()
    flight?.kill()
    playback()
    renderer()
    unsubscribe()
    lock(false)
    trigger.kill()
    gsap.ticker.remove(clock)
    lenis?.destroy()
  }
}
