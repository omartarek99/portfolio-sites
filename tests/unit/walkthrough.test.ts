import { describe, it, expect } from 'vitest'
import { Vector3 } from 'three'
import { chapterAt, itinerary } from '@/lib/store'
import { fitOut } from '@/components/canvas/walk/fitOut'
import { walkPath } from '@/components/canvas/camera/paths'
import { getLevel } from '@/lib/building'
import { loadFloor } from '@/lib/floorLoader'

for (const tower of ['A', 'B'] as const) {
  describe('Tower ' + tower + ' walk', () => {
    const route = itinerary(tower)
    it('enters immediately and ends inside the last room', () => {
      expect(chapterAt(tower, 0)).toBe(0)
      expect(chapterAt(tower, 1 / 10000)).toBe(1)
      expect(chapterAt(tower, 1)).toBe(route.length)
      expect(new Set(route.map((r) => r.space)).size).toBe(route.length)
    })
    for (const [i, stop] of route.entries()) {
      it('moves the eye through ' + stop.space + ' on level ' + stop.level, () => {
        expect(chapterAt(tower, (i + 0.25) / route.length)).toBe(i + 1)
        const rooms = loadFloor(getLevel(tower, stop.level)!)
        expect(rooms.some((r) => r.typeId === stop.space)).toBe(true)
        const {
          dimensions: [w, h, d],
          batch,
        } = fitOut(stop.space, tower)
        expect(batch.groups.size).toBeGreaterThan(4)
        const eye = new Vector3(),
          look = new Vector3(),
          start = new Vector3()
        walkPath(stop.space, 0, start, look)
        for (let step = 0; step <= 50; step++) {
          walkPath(stop.space, step / 50, eye, look)
          expect(Math.abs(eye.x)).toBeLessThan(w - 0.16)
          expect(Math.abs(eye.z)).toBeLessThan(d - 0.16)
          expect(eye.y).toBeGreaterThan(1.32)
          expect(eye.y).toBeLessThan(Math.min(h, 1.84))
          expect(look.distanceTo(eye)).toBeGreaterThan(2)
        }
        expect(start.distanceTo(eye)).toBeGreaterThan(4)
      })
    }
  })
}
