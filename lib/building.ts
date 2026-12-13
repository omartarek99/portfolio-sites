import {
  Building,
  Types,
  Kit,
  Layouts,
  Tenant,
  Notes,
  Schedule,
  type Tower,
  type Level,
  type Config,
} from './schemas'
import config from '@/data/building.json'
import types from '@/data/roomTypes.json'
import kit from '@/data/furnitureKit.json'
import layouts from '@/data/layouts.json'
import tenants from '@/data/tenants.json'
import notes from '@/data/visitorNotes.json'
import a from '@/data/floors.A.json'
import b from '@/data/floors.B.json'

export const building = Building.parse(config)
export const roomTypes = Types.parse(types)
export const furniture = Kit.parse(kit)
export const plans = Layouts.parse(layouts)
export const occupants = Tenant.parse(tenants)
export const visitorNotes = Notes.parse(notes)
export const towers = building.towers
export const findTower = (id: Tower) => towers.find((t) => t.id === id)!
export const elevation = (t: Config, n: number) =>
  n <= 0 ? n * t.floorToFloor : t.groundFloorHeight + (n - 1) * t.floorToFloor
export const height = (t: Config) => elevation(t, t.aboveGroundFloors + 1)
export const levelName = (n: number) => (n < 0 ? 'B' + Math.abs(n) : n === 0 ? 'G' : String(n))
export const opposite = (id: Tower) => (id === 'A' ? 'B' : 'A')
export const getTenant = (id?: string) => occupants.find((o) => o.id === id)
export const categories = Array.from(
  new Map(Object.values(roomTypes).map((type) => [type.category, type])).values(),
)

export function expand(raw: unknown) {
  const schedule = Schedule.parse(raw)
  const tower = schedule.tower
  const config = findTower(tower)
  const levels: Level[] = []
  const explicit = new Set<number>()
  for (const floor of schedule.floors) {
    if (
      explicit.has(floor.level) ||
      floor.level > config.aboveGroundFloors ||
      floor.level < -config.basementLevels
    )
      throw Error('Duplicate or invalid floor ' + floor.level)
    explicit.add(floor.level)
  }
  for (let level = -config.basementLevels; level <= config.aboveGroundFloors; level++) {
    const override = schedule.floors.find((f) => f.level === level)
    const range = schedule.ranges.find((r) => r.from <= level && r.to >= level)
    const tenant = occupants.find((o) => o.tower === tower && o.floors.includes(level))
    const layoutId =
      override?.layoutId ?? tenant?.layouts[tenant.floors.indexOf(level)] ?? range?.layoutId
    if (!layoutId || !plans[layoutId]) throw Error('Missing layout for ' + tower + level)
    const layout = plans[layoutId]
    levels.push({
      ...override,
      tower,
      level,
      id: override?.id ?? tower + '-' + levelName(level),
      tenantId: override?.tenantId ?? tenant?.id,
      layoutId,
      label: override?.label ?? layout.label,
      category: layout.category,
    })
  }
  return levels
}
export const levels = { A: expand(a), B: expand(b) }
export const getLevel = (id: Tower, n: number) => levels[id].find((l) => l.level === n)
export function floorDetails(tower: Tower, n: number, full = false) {
  const f = getLevel(tower, n) ?? getLevel(tower, 0)!
  return full && f.tenantId === 'regus' ? { ...f, ...plans['full-floor'], layoutId: 'full-floor' } : f
}
