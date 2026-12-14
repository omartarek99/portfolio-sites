// Drive the reveal, room transitions and autoplay only while they move.
// Use elapsed time so expensive WebGL frames do not stretch a transition.
export function arrive(
  from: number,
  to: number,
  seconds: number,
  move: (at: number) => void,
  easing: 'sine' | 'linear' = 'sine',
) {
  let first: number | undefined
  let stopped = false
  const step = (now: number) => {
    if (stopped) return
    first ??= now
    const t = Math.min(1, (now - first) / (seconds * 1000))
    const eased = easing === 'linear' ? t : 0.5 - 0.5 * Math.cos(Math.PI * t)
    move(t === 1 ? to : from + (to - from) * eased)
    if (t < 1 && !stopped) id = requestAnimationFrame(step)
  }
  let id = requestAnimationFrame(step)
  return {
    kill() {
      stopped = true
      cancelAnimationFrame(id)
    },
  }
}
