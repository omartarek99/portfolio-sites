import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { chapterAt, enterTour, frame, itinerary, patch, state, useTour } from './store'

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
  const render = () => {
    const s = state()
    if (s.mode !== 'cinematic') return
    const p = (frame.progress = gsap.utils.clamp(
      0,
      1,
      window.scrollY / Math.max(1, ScrollTrigger.maxScroll(window)),
    ))
    const count = itinerary(s.tower).length
    const chapter = chapterAt(s.tower, p)
    frame.inRoom = chapter === 0 ? 0 : p * count - chapter + 1
    if (chapter !== s.chapter) patch({ chapter, hover: null, planRooms: null })
    document.documentElement.style.setProperty('--walk', (100 * frame.inRoom).toFixed(2) + '%')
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
  const jump = (p: number) => {
    const top = p * ScrollTrigger.maxScroll(window)
    if (lenis) lenis.scrollTo(top, { force: true, immediate: true })
    else window.scrollTo(0, top)
    render()
  }
  const stopAuto = () => {
    if (state().playing) patch({ playing: false })
  }
  frame.go = (p) => {
    stopAuto()
    jump(p)
  }
  function play(on: boolean) {
    auto?.kill()
    if (!on) return
    const playback = { p: frame.progress >= 0.999 ? 0 : frame.progress }
    auto = gsap.to(playback, {
      p: 1,
      duration: (1 - playback.p) * itinerary(state().tower).length * 8,
      ease: 'none',
      onUpdate: () => jump(playback.p),
      onComplete: stopAuto,
    })
  }
  const playback = useTour.subscribe((s) => s.playing, play)
  const lock = (locked: boolean) => {
    document.body.classList.toggle('locked', locked)
    if (locked) lenis?.stop()
    else lenis?.start()
  }
  const locked = (s: ReturnType<typeof state>) => s.mode !== 'cinematic' || !!s.modal
  const unsubscribe = useTour.subscribe(locked, lock)
  lock(locked(state()))
  const wheel = (e: WheelEvent) => {
    stopAuto()
    const s = state()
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
  window.addEventListener('wheel', wheel, { capture: true, passive: false })
  window.addEventListener('touchstart', stopAuto, { passive: true })
  window.addEventListener('scroll', render, { passive: true })
  ScrollTrigger.refresh()
  if (state().chapter && !scrollY && state().mode === 'cinematic') jump(0.01)
  render()
  play(state().playing)
  return () => {
    window.removeEventListener('wheel', wheel, true)
    window.removeEventListener('touchstart', stopAuto)
    window.removeEventListener('scroll', render)
    auto?.kill()
    playback()
    unsubscribe()
    lock(false)
    trigger.kill()
    gsap.ticker.remove(clock)
    lenis?.destroy()
  }
}
