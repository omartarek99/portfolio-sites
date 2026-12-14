import type { Tower } from './schemas'
import { floorDetails, getLevel } from './building'
import { loadFloor } from './floorLoader'
import { canEnter } from './procedural/floorLayouts'

export const layerKeys = ['plan', 'labels', 'furniture', 'amenities', 'notes', 'night'] as const
export type Layer = (typeof layerKeys)[number]
export type Lang = 'en' | 'ar'
export type Mode = 'cinematic' | 'explore' | 'floor' | 'room'
export type Route = {
  mode: Mode
  tower: Tower
  level: number
  room: string | null
  lang: Lang
  layers: Layer[]
  full: boolean
}
export const defaults: Route = {
  mode: 'cinematic',
  tower: 'A',
  level: 20,
  room: null,
  lang: 'en',
  layers: ['furniture'],
  full: false,
}
export function readRoute(url: string): Route {
  const q = new URLSearchParams(url)
  const tower = q.get('tower') === 'B' ? 'B' : 'A'
  const lang = q.get('lang') === 'ar' ? 'ar' : 'en'
  const req = q.get('floor')
  const floor = req
    ? getLevel(tower, req === 'G' ? 0 : req.startsWith('B') ? -Number(req.slice(1)) : Number(req))
    : undefined
  const full = floor?.tenantId === 'regus' && q.get('full') === '1'
  const rooms = floor ? loadFloor(floorDetails(tower, floor.level, full)) : []
  const id = q.get('room')
  const room =
    rooms.find(
      (r) =>
        canEnter(r) &&
        (r.id === id ||
          (id === tower.toLowerCase() + floor?.level + '-cafe' && r.typeId.startsWith('cafe-'))),
    )?.id ?? null
  const mode = room ? 'room' : floor ? 'floor' : q.has('tower') ? 'explore' : 'cinematic'
  const keys = q.get('layers')?.split(',')
  const layers = keys
    ? layerKeys.filter((k) => keys.includes(k) || (k === 'furniture' && !keys.includes('empty')))
    : defaults.layers
  return { tower, level: floor?.level ?? defaults.level, room, full, mode, lang, layers }
}
export function urlFor(r: Route) {
  const q = new URLSearchParams()
  if (r.mode !== 'cinematic') q.set('tower', r.tower)
  if (r.mode === 'floor' || r.mode === 'room') q.set('floor', String(r.level))
  if (r.room) q.set('room', r.room)
  if (r.full) q.set('full', '1')
  if (r.lang === 'ar') q.set('lang', 'ar')
  const optional = r.layers.filter((l) => l !== 'furniture') as string[]
  if (!r.layers.includes('furniture')) optional.push('empty')
  if (optional.length) q.set('layers', optional.join(','))
  return q.size ? '?' + q.toString().replaceAll('%2C', ',') : ''
}
