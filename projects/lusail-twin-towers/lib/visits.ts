import { building, findTower, elevation } from './building'
import type { Space, Tower } from './schemas'

// In room coordinates +z is the entrance. The camera and the curtain wall
// share these measurements, including the deeper two-storey podium.
export const roomDimensions: Record<Space, [number, number, number]> = {
  'lobby-main': [4, 5.5, 10.4],
  'office-vip': [2.73, 3.25, 8.1],
  'business-lounge': [4, 3.3, 7.3],
  boardroom: [4, 3.22, 5.86],
  'cafe-planb': [4, 3.4, 14],
  'cafe-212': [4, 3.55, 14],
  'retail-unit': [4, 3.4, 5.86],
  'office-standard': [4, 3.2, 8.8],
}

// Eye xyz, target xyz, vertical field of view, horizontal and vertical offsets.
export type Pose = [number, number, number, number, number, number, number, number, number]
export const enterAt = (index: number) => (index === 0 ? 0.3 : 0.205)
export const leaveAt = 0.815

export function roomsInTower(tower: Tower) {
  const t = findTower(tower)
  return building.journey[tower].map(({ space, level }, i) => {
    const [w, h, d] = roomDimensions[space]
    const podium = level < building.podium.levels
    const x =
      t.position[0] +
      (level === 0
        ? 0
        : (i % 2 ? -1 : 1) * Math.min(4, t.footprint.width * 0.5 - t.footprint.cornerRadius - w - 0.5))
    const y = elevation(t, level) + (level === 0 ? 0.38 : 0.18)
    const front = podium ? building.podium.footprint.depth / 2 : t.position[2] + t.footprint.depth / 2
    return { tower, space, level, w, h, d, x, y, front, podium, center: front - d, index: i }
  })
}
export type Visit = ReturnType<typeof roomsInTower>[number]
export function nearVisit(room: Visit, chapter: number) {
  // Keep the lobby's neighbours mounted across the first wheel stroke.
  return Math.abs(Math.max(0, chapter - 1) - room.index) <= 1
}
export const visits = { A: roomsInTower('A'), B: roomsInTower('B') }
