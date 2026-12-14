import { describe, it, expect } from 'vitest'
import { Vector3 } from 'three'
import { chapterAt, itinerary } from '@/lib/store'
import { fitOut } from '@/components/canvas/walk/fitOut'
import { flight } from '@/components/canvas/camera/flight'
import { visits, enterAt, leaveAt, type Pose } from '@/lib/visits'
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
    it.each([
      [1440, 900],
      [375, 812],
      [672, 610],
    ])('passes through every open bay at %ix%i in both directions', (width, height) => {
      const path = flight(tower, width, height)
      const rooms = visits[tower]
      expect(path(0)[2]).toBeGreaterThan(120)
      expect(path(0)[1]).toBeCloseTo(1.62)
      for (const [i, room] of rooms.entries()) {
        const t = i + enterAt(i)
        const crossing = [...path(t)]
        const [x, y, z] = crossing
        expect(x).toBeCloseTo(room.x)
        expect(z).toBeCloseTo(room.front)
        expect(y - room.y).toBeGreaterThan(1.3)
        expect(y - room.y).toBeLessThan(room.h)
        expect(path(t - 0.018)[2]).toBeGreaterThan(room.front)
        expect(path(t + 0.018)[2]).toBeLessThan(room.front)
        for (let j = 0; j <= 48; j++) {
          const p = t + (((i === rooms.length - 1 ? i + 1 : i + leaveAt) - t) * j) / 48
          const [px, py, pz] = path(p)
          expect(Math.abs(px - room.x)).toBeLessThan(room.w)
          expect(py).toBeGreaterThan(room.y)
          expect(py).toBeLessThan(room.y + room.h)
          expect(pz).toBeGreaterThan(room.front - 2 * room.d)
          expect(pz).toBeLessThanOrEqual(room.front + 0.00001)
        }
        if (i < rooms.length - 1) {
          expect(path(i + leaveAt)[2]).toBeCloseTo(room.front)
          expect(path(i + 1)[2]).toBeGreaterThan(Math.max(room.front, rooms[i + 1].front) + 15)
        }
        expect(path(t)).toEqual(crossing)
      }
    })
    it('brakes before every doorway and crosses it with a settled lens', () => {
      const sample = flight(tower, 1440, 900)
      const displacement = (at: number) => {
        const a = new Vector3().fromArray(sample(at))
        return a.distanceTo(new Vector3().fromArray(sample(at + 0.012)))
      }
      for (const [i] of route.entries()) {
        const door = i + enterAt(i)
        expect(displacement(door)).toBeLessThan(0.5 * displacement(door - 0.055))
        expect(displacement(door)).toBeGreaterThan(0)
        const lens = sample(door)[6]
        expect(sample(door + 0.03)[6]).toBeCloseTo(lens, 2)
      }
    })
    it('starts at the selected orbit and joins the same path without cutting through a tower', () => {
      const rear: Pose = [-45, 127, -205, 0, 74, 0, 45, -0.087, -0.018]
      const sample = flight(tower, 1400, 800, false, rear)
      expect(sample(0)).toEqual(rear)
      for (let j = 0; j < 125; j++) {
        const [x, , z] = sample(j / 1000)
        expect(Math.hypot(x, z)).toBeGreaterThan(95)
      }
      expect(sample(0.202)).toEqual(flight(tower, 1400, 800)(0.202))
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
