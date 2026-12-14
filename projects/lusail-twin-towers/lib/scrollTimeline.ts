import Lenis from 'lenis'
import { arrive, streetPace } from './arrival'
import { enterAt, leaveAt } from './visits'
import { chapterAt, enterTour, frame, itinerary, patch, state, useTour } from './store'

// One short native scroll interval precedes the room path. Its end is a
// resting place for the title, independent of the route's number of stops.
const lead = 160
const revealSeconds = 1.04
// At fractional zoom the browser can settle on either side of the title
// by half a device pixel. Keep the gesture handler and camera in agreement.
function scrollPosition() {
  const y = Math.max(0, window.scrollY)
  return Math.abs(y - lead) <= 0.5 / window.devicePixelRatio + 0.01 ? lead : y
}

export function timeline(reduced: boolean) {
  const lenis = reduced
    ? null
    : new Lenis({
        autoRaf: true,
        lerp: 0.095,
        smoothWheel: true,
        prevent: (node) => node.hasAttribute('data-lenis-prevent'),
      })
  const root = document.documentElement
  const travel = document.getElementById('travel')!
  const main = document.querySelector('main')!
  let viewport = innerHeight
  let endOfTour = travel.offsetHeight - viewport
  let lastAfter = -1
  let caption = -1
  let controls: boolean | undefined
  const clamp = (x: number) => Math.max(0, Math.min(1, x))
  const render = (y = scrollPosition()) => {
    const s = state()
    if (s.mode !== 'cinematic') return
    const after = clamp((y - endOfTour) / viewport)
    if (lastAfter !== after) {
      lastAfter = after
      main.style.opacity = after ? String(1 - after) : ''
      root.style.setProperty('--photo-scale', String(reduced ? 1 : 1.13 - 0.13 * after))
      const gallery = String(after > 0)
      if (root.dataset.gallery !== gallery) root.dataset.gallery = gallery
      if (main.inert !== (after === 1)) main.inert = after === 1
    }
    const p = clamp((y - lead) / Math.max(1, endOfTour - lead))
    const reveal = clamp(y / lead)
    const moved = frame.progress !== p || frame.reveal !== reveal
    frame.progress = p
    frame.reveal = reveal
    const title = y > 0 && p === 0
    const count = itinerary(s.tower).length
    const chapter = chapterAt(s.tower, p)
    const u = chapter === 0 ? 0 : p * count - chapter + 1
    if (chapter !== s.chapter || title !== s.title)
      patch({ chapter, title, hover: null, planRooms: null })
    if (moved && (!reduced || chapter !== s.chapter || title !== s.title)) frame.invalidate()
    const instant = reduced || s.render === 'fallback'
    if (s.departure && (p === 0 || p * count >= 0.202)) patch({ departure: null })
    const approach = enterAt(chapter - 1)
    const atWindow = u >= approach && (chapter === count || u <= leaveAt)
    const mix =
      instant ||
      (u >= (chapter === 1 ? 0.045 : approach - 0.045) && (chapter === count || u <= leaveAt + 0.026))
        ? 1
        : 0
    if (mix !== caption) {
      caption = mix
      main.style.setProperty('--caption', String(mix))
      main.style.setProperty('--scrim', String(0.62 + 0.38 * mix))
    }
    if (controls !== (instant || atWindow)) {
      controls = instant || atWindow
      main.style.setProperty('--controls', controls ? 'visible' : 'hidden')
    }
    const phase =
      chapter === 0
        ? title
          ? 'title'
          : 'overview'
        : instant || atWindow
          ? 'inside'
          : u < approach
            ? 'approach'
            : 'leaving'
    if (root.dataset.flight !== phase) root.dataset.flight = phase
  }
  // Wheel bursts and touch inertia can span an entire doorway in a frame.
  // Follow the scroll position on a bounded clock. The camera, captions
  // and mounted rooms always advance together, even on the reverse trip.
  let followId = 0
  let lastTime = 0
  let target = 0
  const stopFollowing = () => {
    cancelAnimationFrame(followId)
    followId = 0
  }
  const follow = (now: number) => {
    followId = 0
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000))
    lastTime = now
    const span = endOfTour - lead
    const count = itinerary(state().tower).length
    const current = frame.progress * span
    const gap = Math.max(0, target - lead) - current
    if (Math.abs(gap) < 0.35) {
      render(target)
      return
    }
    const room = frame.progress * count
    const distance = Math.abs((room % 1) - enterAt(Math.floor(room)))
    const speed = 0.32 + 0.38 * clamp(distance / 0.14)
    // Keep large intentional skips responsive. A single small gesture
    // travels at the slower threshold speed regardless of refresh rate.
    const unit = span / count
    const remaining = Math.abs(gap) / unit
    const base = Math.max(speed, remaining * 1.8)
    // Slow the avenue for a normal scroll or swipe. Ease out of the
    // extra travel time for a deliberate skip several floors ahead.
    const weight = clamp((1.45 - remaining) / 0.75) * (gap > 0 ? 1 : 0.42)
    const pace = 1 / base + streetPace(room) * weight
    const midpoint = room + (Math.sign(gap) * dt) / (2 * pace)
    const limit = unit / (1 / base + streetPace(midpoint) * weight)
    const step = Math.min(
      Math.abs(gap) * (1 - Math.exp(-dt * (room < enterAt(0) ? 10 : 18))),
      limit * dt,
    )
    render(lead + current + Math.sign(gap) * step)
    followId = requestAnimationFrame(follow)
  }
  const scrub = () => {
    const s = state()
    if (s.mode !== 'cinematic' || s.modal || s.playing) return
    target = scrollPosition()
    const reversingStreet = frame.progress > 0 && frame.progress * itinerary(s.tower).length < enterAt(0)
    if (
      reduced ||
      s.render !== 'webgl' ||
      (target <= lead && !reversingStreet) ||
      target >= endOfTour ||
      lastAfter > 0
    ) {
      stopFollowing()
      render(target)
    } else if (!followId && Math.abs(target - lead - frame.progress * (endOfTour - lead)) > 0.5) {
      lastTime = performance.now()
      followId = requestAnimationFrame(follow)
    }
  }
  // Measure only when the scroll track or viewport changes. In particular,
  // the height of the photo gallery never changes a room's position.
  const measure = () => {
    viewport = innerHeight
    endOfTour = travel.offsetHeight - viewport
    if (followId) target = scrollPosition()
    else render()
  }
  const resize = new ResizeObserver(measure)
  resize.observe(travel)
  window.addEventListener('resize', measure)
  let auto: ReturnType<typeof arrive> | undefined
  let flight: { kill(): void } | undefined
  const jumpToY = (top: number) => {
    stopFollowing()
    if (lenis) lenis.scrollTo(top, { force: true, immediate: true })
    else window.scrollTo(0, top)
    // Preserve subpixel progress during slow programmed dolly shots.
    render(top)
  }
  const jump = (p: number) => jumpToY(lead + p * (endOfTour - lead))
  let revealing = false
  const stopAuto = () => {
    revealing = false
    flight?.kill()
    if (state().playing) patch({ playing: false })
  }
  const reveal = (forward: boolean) => {
    stopAuto()
    const end = forward ? lead : 0
    if (reduced || scrollPosition() > lead || state().render === 'fallback') {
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
    flight = arrive(frame.progress, p, seconds, jump, 'sine', itinerary(state().tower).length)
  }
  function play(on: boolean) {
    auto?.kill()
    if (!on) return
    flight?.kill()
    revealing = false
    const from = frame.progress >= 0.999 ? 0 : frame.progress
    auto = arrive(
      from,
      1,
      (1 - from) * itinerary(state().tower).length * 11.5,
      (p) => {
        jump(p)
        if (p === 1) {
          stopAuto()
          if (lenis) lenis.scrollTo(endOfTour + viewport, { duration: 1.6 })
          else jumpToY(endOfTour + viewport)
        }
      },
      'linear',
      reduced || state().render === 'fallback' ? 0 : itinerary(state().tower).length,
    )
  }
  const playback = useTour.subscribe((s) => s.playing, play)
  // A GPU failure can switch to stills while the camera is on the approach.
  // Update the caption and floor actions even if the visitor has stopped.
  const renderer = useTour.subscribe(
    (s) => s.render,
    () => {
      stopFollowing()
      render()
    },
  )
  const lock = (locked: boolean) => {
    document.body.classList.toggle('locked', locked)
    if (locked) {
      stopFollowing()
      if (state().mode !== 'cinematic') {
        main.inert = false
        main.style.opacity = ''
        lastAfter = -1
      }
      flight?.kill()
      lenis?.stop()
    } else {
      lenis?.start()
      // enterTour installs the orbit pose before it moves the scroll track.
      if (!state().departure) render()
    }
  }
  const locked = (s: ReturnType<typeof state>) => s.mode !== 'cinematic' || !!s.modal
  const unsubscribe = useTour.subscribe(locked, lock)
  lock(locked(state()))
  // A second gesture can reverse a long glide before it reaches the
  // original scroll target. Start it at the position the visitor sees.
  const resumeAtCamera = (direction: number) => {
    if (!followId || frame.progress * itinerary(state().tower).length >= enterAt(0)) return
    const top = lead + frame.progress * (endOfTour - lead)
    if ((target - top) * direction < -1) jumpToY(top)
  }
  let lastWheel = -Infinity
  let gestureStart = -Infinity
  let direction = 0
  const wheel = (e: WheelEvent) => {
    const s = state()
    if (s.modal || e.ctrlKey || !e.deltaY || (e.target as Element)?.closest?.('[data-lenis-prevent]'))
      return
    resumeAtCamera(Math.sign(e.deltaY))
    if (s.mode === 'cinematic' && scrollPosition() <= lead) {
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
      !s.indexOpen &&
      e.deltaY > 0 &&
      !(e.target as Element)?.closest?.('.index,.quick')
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
      if (event.touches.length === 1) resumeAtCamera(-1)
      stopAuto()
    }
    consumed = false
    firstTouch =
      !s.modal && s.mode === 'cinematic' && scrollPosition() <= lead && event.touches.length === 1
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
  // Sample a smoothed wheel step on the frame that writes it. Native
  // touch, history and keyboard scrolling still come through scroll.
  const onStep = () => {
    if (lenis?.isScrolling === 'smooth') scrub()
  }
  const onScroll = () => {
    if (lenis?.isScrolling !== 'smooth') scrub()
  }
  lenis?.on('scroll', onStep)
  window.addEventListener('scroll', onScroll, { passive: true })
  if (state().chapter && !scrollY && state().mode === 'cinematic') jump(0.01)
  render()
  play(state().playing)
  return () => {
    window.removeEventListener('wheel', wheel, true)
    window.removeEventListener('touchstart', touchStart, true)
    window.removeEventListener('touchmove', touchMove, true)
    window.removeEventListener('touchend', touchEnd, true)
    window.removeEventListener('touchcancel', cancelTouch, true)
    lenis?.off('scroll', onStep)
    stopFollowing()
    window.removeEventListener('scroll', onScroll)
    auto?.kill()
    flight?.kill()
    playback()
    renderer()
    unsubscribe()
    resize.disconnect()
    window.removeEventListener('resize', measure)
    document.body.classList.remove('locked')
    frame.showTitle = () => {}
    lenis?.destroy()
  }
}
