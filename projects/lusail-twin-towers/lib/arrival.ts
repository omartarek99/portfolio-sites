import { enterAt } from './visits'

// Time is measured in seconds, distance in rooms. The extra time is
// confined to the boulevard and tapers to zero speed adjustment at the door.
const door = enterAt(0)
const ramp = 0.054
const cruise = 4.25 / (door - ramp)
export function streetPace(at: number) {
  return cruise * Math.max(0, Math.min(1, at / ramp, (door - at) / ramp))
}

// Integral of streetPace, for seeking to an exact playback time.
function streetDelay(at: number) {
  const p = Math.min(door, Math.max(0, at))
  if (p < ramp) return (cruise * p * p) / (2 * ramp)
  if (p > door - ramp) return cruise * (door - ramp - (door - p) ** 2 / (2 * ramp))
  return cruise * (p - ramp * 0.5)
}

export function playbackClock(
  from: number,
  to: number,
  seconds: number,
  linear: boolean,
  rooms: number,
) {
  const position = (t: number) => from + (to - from) * (linear ? t : 0.5 - 0.5 * Math.cos(Math.PI * t))
  const start = streetDelay(from * rooms)
  const extra = Math.max(0, streetDelay(to * rooms) - start)
  const duration = seconds + extra
  function at(elapsed: number) {
    if (elapsed <= 0) return from
    if (elapsed >= duration) return to
    // Once through the entrance, resume the original clock exactly.
    if (!extra || (elapsed >= extra && position((elapsed - extra) / seconds) * rooms >= door))
      return position((elapsed - extra) / seconds)
    // Invert the monotonic street clock without accumulating frame error.
    let low = 0,
      high = 1
    for (let i = 0; i < 22; i++) {
      const t = (low + high) * 0.5
      if (t * seconds + streetDelay(position(t) * rooms) - start < elapsed) low = t
      else high = t
    }
    return position((low + high) * 0.5)
  }
  return { duration, at }
}

// Drive the reveal, room transitions and autoplay only while they move.
// Use elapsed time so expensive WebGL frames do not stretch a transition.
export function arrive(
  from: number,
  to: number,
  seconds: number,
  move: (at: number) => void,
  easing: 'sine' | 'linear' = 'sine',
  rooms = 0,
) {
  const clock = playbackClock(from, to, seconds, easing === 'linear', rooms)
  let first: number | undefined
  let stopped = false
  const step = (now: number) => {
    if (stopped) return
    first ??= now
    const elapsed = (now - first) / 1000
    move(clock.at(elapsed))
    if (elapsed < clock.duration && !stopped) id = requestAnimationFrame(step)
  }
  let id = requestAnimationFrame(step)
  return {
    kill() {
      stopped = true
      cancelAnimationFrame(id)
    },
  }
}
