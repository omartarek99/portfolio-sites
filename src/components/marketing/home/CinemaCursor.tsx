'use client'

import { useEffect, useRef } from 'react'

/**
 * A ring that trails the mouse on desktop and grows into a labelled disc over anything marked
 * `data-cursor="<label>"` (the work cards say "View"). The normal cursor stays. Off on touch
 * screens and when the visitor asks for reduced motion.
 */
export function CinemaCursor() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!matchMedia('(pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ring = el.firstElementChild as HTMLElement
    let x = 0
    let y = 0
    let cx = 0
    let cy = 0
    let frame = 0
    let started = false

    const tick = () => {
      cx += (x - cx) * 0.22
      cy += (y - cy) * 0.22
      el.style.transform = `translate3d(${cx}px, ${cy}px, 0)`
      frame = Math.abs(x - cx) + Math.abs(y - cy) > 0.3 ? requestAnimationFrame(tick) : 0
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      x = event.clientX
      y = event.clientY
      if (!started) {
        started = true
        cx = x
        cy = y
      }
      const target = event.target instanceof Element ? event.target.closest('[data-cursor]') : null
      const text = target?.getAttribute('data-cursor') ?? ''
      if (ring.textContent !== text) ring.textContent = text
      el.dataset.active = text ? 'true' : 'false'
      el.dataset.visible = 'true'
      if (!frame) frame = requestAnimationFrame(tick)
    }
    const leave = () => {
      el.dataset.visible = 'false'
    }

    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
      cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <div ref={ref} aria-hidden="true" className="vz-cursor">
      <span />
    </div>
  )
}
