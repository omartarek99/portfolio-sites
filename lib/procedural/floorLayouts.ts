import type { Level, Point, Room } from '../schemas'
import { plans, roomTypes, findTower, visitorNotes } from '../building'
import { area, bounds, clipCorners, rect } from './polygon'
import { random } from './rng'

export function notesFor(f: Level) {
  return visitorNotes.filter(
    ({ scope: s }) =>
      (s.tower === '*' || s.tower === f.tower) && (s.floors === '*' || s.floors.includes(f.level)),
  )
}

export function generateRooms(f: Level): Room[] {
  if (f.rooms?.length) return f.rooms
  const footprint = findTower(f.tower).footprint
  const hx = footprint.width / 2 - 0.4,
    hz = footprint.depth / 2 - 0.4
  const plan = plans[f.layoutId],
    rooms: Room[] = [],
    rng = random(f.id)
  const ring = 9.6
  function add(typeId: string, p: Point[], doorSide: number, outer = false) {
    const type = roomTypes[typeId]
    if (!type) throw Error('Unknown room type ' + typeId)
    const b = bounds(p)
    const atEdge = (i: number, side: number) => {
      const a = p[i],
        c = p[(i + 1) % p.length],
        axis = side % 2 ? 0 : 1,
        edge = [b.z0, b.x1, b.z1, b.x0][side]
      return Math.abs(a[axis] - edge) + Math.abs(c[axis] - edge) < 0.01
    }
    let wallIndex = p.findIndex((_, i) => atEdge(i, doorSide))
    if (wallIndex < 0) wallIndex = 0
    const first = p[wallIndex],
      last = p[(wallIndex + 1) % p.length],
      length = Math.hypot(last[0] - first[0], last[1] - first[1])
    const along = doorSide % 2 ? 1 : 0
    const near = Math.max(Math.min(first[along], last[along]) + 0.8, -ring + 0.9)
    const far = Math.min(Math.max(first[along], last[along]) - 0.8, ring - 0.9)
    const t = near <= far ? Math.abs(((near + far) / 2 - first[along]) / length) : 0.5
    const number = rooms.filter((r) => r.typeId === typeId).length + 1
    const id = f.tower.toLowerCase() + f.level + '-' + typeId + (number > 1 ? '-' + number : '')
    const tenantId =
      (f.tenantId === 'regus' && outer) || (type.category === 'cafe' && f.tenantId)
        ? f.tenantId
        : undefined
    const access =
      type.category === 'service' ||
      ['cafe-kitchen', 'plant-room', 'enterprise-it-room'].includes(typeId)
        ? 'staff'
        : typeId.startsWith('private-office') || typeId === 'coworking-dedicated'
          ? 'always'
          : typeId === 'day-office'
            ? 'day'
            : tenantId === 'regus'
              ? 'members'
              : type.category === 'office'
                ? 'private'
                : 'public'
    const angle = (doorSide * Math.PI) / 2
    const glazedWalls = outer
      ? p
          .map((_, i) => i)
          .filter(
            (i) =>
              atEdge(i, (doorSide + 2) % 4) ||
              (Math.abs(p[i][0] - p[(i + 1) % p.length][0]) > 0.01 &&
                Math.abs(p[i][1] - p[(i + 1) % p.length][1]) > 0.01),
          )
      : []
    rooms.push({
      id,
      typeId,
      name: type.name,
      polygon: p,
      doors: [
        { wallIndex, t, width: Math.min(length * 0.72, typeId === 'washroom-accessible' ? 1.25 : 1.05) },
      ],
      glazedWalls,
      capacity: typeId === 'office-standard' ? 12 + Math.floor(rng() * 6) : type.capacity,
      area_m2: Math.round(area(p) * 10) / 10,
      furnitureSet: type.furnitureSet,
      tenantId,
      description: type.description,
      access,
      camera: {
        position: [b.x + Math.sin(angle) * b.w * 0.4, 2.45, b.z - Math.cos(angle) * b.d * 0.4],
        target: [b.x, 1.25, b.z],
      },
      notesIds: notesFor(f)
        .filter((note) => typeId.startsWith(note.anchor))
        .map((n) => n.id),
    })
  }
  plan.sides.forEach((side, i) => {
    const span = i % 2 ? (plan.sides[0].length > 3 ? ring - 1.8 : ring) : hx
    let pos = -span
    for (const entry of side) {
      const size = (2 * span * entry.weight) / side.reduce((s, v) => s + v.weight, 0)
      const depth = Math.min((i % 2 ? hx : hz) - ring, roomTypes[entry.typeId].areaRange[1] / size)
      const raw = [
        rect(pos, -hz, pos + size, -hz + depth),
        rect(hx - depth, pos, hx, pos + size),
        rect(pos, hz - depth, pos + size, hz),
        rect(-hx, pos, -hx + depth, pos + size),
      ][i]
      add(entry.typeId, clipCorners(raw, hx, hz, footprint.cornerRadius - 0.4), (i + 2) % 4, true)
      pos += size
    }
  })
  add('elevator-bank', rect(-4.7, -2, 4.7, 2), 2)
  add('stairwell', rect(-7.8, -2, -4.8, 2), 3)
  add('stairwell', rect(4.8, -2, 7.8, 2), 1)
  add('washroom-m', rect(-7.8, -7.8, -2.9, -3.8), 0)
  add('washroom-accessible', rect(-2.9, -7.8, 0.2, -3.8), 0)
  add('washroom-f', rect(0.2, -7.8, 5.1, -3.8), 0)
  add('riser', rect(5.1, -7.8, 7.8, -3.8), 0)
  add('pantry-shared', rect(-7.8, 3.8, -3.6, 7.8), 2)
  if (plan.prayer) add('prayer-room', rect(-3.6, 3.8, 2, 7.8), 2)
  add('electrical', rect(plan.prayer ? 2 : -3.6, 3.8, 5, 7.8), 2)
  add('janitor', rect(5, 3.8, 7.8, 7.8), 2)
  const seen = new Map<string, number>()
  for (const r of rooms) {
    if (rooms.filter((other) => other.typeId === r.typeId).length === 1) continue
    const n = (seen.get(r.typeId) ?? 0) + 1
    seen.set(r.typeId, n)
    const suffix = ' ' + String(n).padStart(2, '0')
    r.name = { en: r.name.en + suffix, ar: r.name.ar + suffix }
  }
  return rooms
}
export const canEnter = (room: Room) => roomTypes[room.typeId].category !== 'service'
export function pinsFor(f: Level, rooms: Room[]) {
  return notesFor(f).flatMap((note) =>
    rooms
      .filter((r) => r.notesIds?.includes(note.id) ?? r.typeId.startsWith(note.anchor))
      .slice(0, note.anchor === 'stairwell' ? 2 : 1)
      .map((room) => ({ note, room })),
  )
}
