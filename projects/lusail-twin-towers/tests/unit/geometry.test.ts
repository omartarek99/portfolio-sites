import { describe, it, expect } from 'vitest'
import { building, levels, roomTypes, floorDetails, plans } from '@/lib/building'
import { area, bounds, inside } from '@/lib/procedural/polygon'
import { generateRooms, pinsFor } from '@/lib/procedural/floorLayouts'
import { placeFurniture } from '@/lib/procedural/furniturePlacement'
import { loadFloor, cacheSize, prefetch } from '@/lib/floorLoader'
import { defaults, urlFor, readRoute } from '@/lib/urlSync'
import { search } from '@/lib/search'
import ar from '@/data/i18n/ar.json'
import en from '@/data/i18n/en.json'

const entries = [...levels.A, ...levels.B, floorDetails('A', 11, true)]
const layouts = new Map(entries.map((f) => [f.layoutId, f]))
describe('illustrative floor plates', () => {
  it('covers all layouts and room types', () => {
    expect([...layouts.keys()].sort()).toEqual(Object.keys(plans).sort())
    const types = new Set(entries.flatMap((f) => generateRooms(f).map((r) => r.typeId)))
    expect([...types].sort()).toEqual(Object.keys(roomTypes).sort())
    expect(
      Object.fromEntries(Array.from(layouts, ([k, v]) => [k, generateRooms(v).length])),
    ).toMatchSnapshot()
  })
  for (const [id, f] of layouts)
    it(id + ' has doors, disjoint rooms and furniture inside the footprint', () => {
      const rooms = generateRooms(f)
      expect(rooms).toEqual(generateRooms(f))
      for (const [i, r] of rooms.entries()) {
        const box = bounds(r.polygon)
        expect(Math.abs(r.area_m2 - area(r.polygon))).toBeLessThan(0.06)
        const range = roomTypes[r.typeId].areaRange
        expect(r.area_m2, r.id).toBeGreaterThanOrEqual(range[0] * 0.9)
        expect(r.area_m2, r.id).toBeLessThanOrEqual(range[1] * 1.1)
        expect(r.doors.length).toBeGreaterThan(0)
        for (const door of r.doors) {
          const a = r.polygon[door.wallIndex],
            b = r.polygon[(door.wallIndex + 1) % r.polygon.length]
          const x = a[0] + (b[0] - a[0]) * door.t,
            z = a[1] + (b[1] - a[1]) * door.t
          expect(Math.hypot(a[0] - b[0], a[1] - b[1]), r.id).toBeGreaterThan(door.width)
          expect(
            rooms.some((rr) => rr !== r && inside(x, z, rr.polygon)),
            r.id + ' blocked door',
          ).toBe(false)
        }
        for (const other of rooms.slice(i + 1)) {
          const c = bounds(other.polygon)
          const dx = Math.min(box.x1, c.x1) - Math.max(box.x0, c.x0)
          const dz = Math.min(box.z1, c.z1) - Math.max(box.z0, c.z0)
          expect(Math.min(dx, dz), r.id + ' overlaps ' + other.id).toBeLessThan(0.001)
        }
        const items = placeFurniture(r)
        expect(items.length, r.id).toBeGreaterThan(0)
        for (const item of items) expect(inside(item.x, item.z, r.polygon), r.id).toBe(true)
      }
    })
  it('bounds the cache and keeps the focused plate', () => {
    for (const f of entries) {
      prefetch(f)
      expect(loadFloor(f)).toEqual(generateRooms(f))
      expect(cacheSize()).toBeLessThanOrEqual(6)
    }
  })
  it('scopes notes to their floor and marks both stairwells', () => {
    const f = floorDetails('A', 6),
      g = floorDetails('A', 20)
    expect(pinsFor(f, loadFloor(f))).toHaveLength(4)
    expect(pinsFor(g, loadFloor(g))).toHaveLength(5)
    expect(building.verified).toBe(false)
  })
})
it('round-trips Arabic, visitor layers and room routes', () => {
  const route = readRoute('?tower=A&floor=20&room=a20-cafe&lang=ar&layers=plan,notes')
  expect(route.room).toBe('a20-cafe-planb')
  expect(readRoute(urlFor(route))).toEqual(route)
  expect(readRoute('?tower=B&floor=11&room=a11-foo').mode).toBe('floor')
  expect(readRoute('?floor=999')).toEqual(defaults)
  expect(Object.keys(en)).toEqual(Object.keys(ar))
})
it('searches named rooms, floor numbers, tenants and both languages', () => {
  expect(search('boardroom')[0].id).toBe('a12-boardroom')
  expect(search('212')[0].level).toBe(30)
  expect(search('meeting room 12')[0].level).toBe(12)
  expect(search('Regus')[0].tower).toBe('A')
  expect(search('قاعة مجلس الإدارة')[0].id).toBe('a12-boardroom')
})
