// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import FloorIndex from '@/components/ui/FloorIndex'
import RoomPanel from '@/components/ui/RoomPanel'
import { patch, state } from '@/lib/store'
import { levels, floorDetails } from '@/lib/building'
import { generateRooms, canEnter } from '@/lib/procedural/floorLayouts'
beforeEach(() => {
  cleanup()
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: class {
      observe() {}
      disconnect() {}
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: () => {} })
  patch({ mode: 'floor', tower: 'A', level: 12, lang: 'en', reduced: true })
})
it('selects the next accessible floor from the index', () => {
  const view = render(<FloorIndex />)
  const b = view.getByRole('button', { name: /Floor 12 ·/ })
  b.focus()
  fireEvent.keyDown(b, { key: 'ArrowDown' })
  expect(state().level).toBe(11)
})
it('renders all enterable room types with their dimensions and access', () => {
  const types = new Set<string>()
  for (const f of [...levels.A, floorDetails('A', 11, true)])
    for (const r of generateRooms(f).filter(canEnter)) {
      if (types.has(r.typeId)) continue
      types.add(r.typeId)
      patch({ mode: 'room', room: r.id, level: f.level, full: f.layoutId === 'full-floor' })
      const result = render(<RoomPanel room={r} />)
      expect(result.getByRole('heading').textContent).toBe(r.name.en)
      expect(result.container.textContent).toContain(r.description.en)
      expect(result.container.textContent).toContain(String(r.area_m2))
      result.unmount()
    }
  expect(types.size).toBeGreaterThan(40)
})
