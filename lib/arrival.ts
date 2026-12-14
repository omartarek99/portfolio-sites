// The first WebGL frames can take longer than GSAP's lag threshold on a
// software renderer. Use elapsed frame time just for the exterior approach
// so a slow device still reaches the lobby on the same easing curve.
export function arrive(from: number, to: number, seconds: number, move: (at: number) => void) {
  let first: number | undefined
  let stopped = false
  const step = (now: number) => {
    if (stopped) return
    first ??= now
    const t = Math.min(1, (now - first) / (seconds * 1000))
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * t)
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
