import type { Level, Room } from './schemas'
import { getLevel } from './building'
import { generateRooms } from './procedural/floorLayouts'
const cache = new Map<string, Room[]>()
export const cacheSize = () => cache.size
export function loadFloor(f: Level) {
  const key = f.id + ':' + f.layoutId
  const rooms = cache.get(key) ?? generateRooms(f)
  cache.delete(key)
  cache.set(key, rooms)
  if (cache.size > 6) cache.delete(cache.keys().next().value!)
  return rooms
}
export function prefetch(f: Level) {
  for (const step of [-2, 2, -1, 1]) {
    const neighbour = getLevel(f.tower, f.level + step)
    if (neighbour) loadFloor(neighbour)
  }
  loadFloor(f)
}
