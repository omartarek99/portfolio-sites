import { writeFileSync, existsSync, readdirSync } from 'node:fs'
import { building, levels, roomTypes, occupants, plans, furniture, getLevel } from '../lib/building'
import { RoomData, Dictionary } from '../lib/schemas'
import { generateRooms } from '../lib/procedural/floorLayouts'
import en from '../data/i18n/en.json'
import ar from '../data/i18n/ar.json'
import assert from 'node:assert/strict'

assert.deepEqual(Object.keys(Dictionary.parse(en)).sort(), Object.keys(Dictionary.parse(ar)).sort())
for (const t of occupants)
  t.floors.forEach((n, i) => assert(getLevel(t.tower, n) && plans[t.layouts[i]], t.id))
for (const type of Object.values(roomTypes)) assert(furniture.sets[type.furnitureSet], type.name.en)
for (const set of Object.values(furniture.sets))
  for (const item of set) assert(furniture.items[item.itemId], item.itemId)
const ids = new Set<string>()
for (const tower of building.towers) {
  const tour = building.journey[tower.id]
  assert.equal(new Set(tour.map((stop) => stop.space)).size, tour.length, 'Repeated space in room tour')
  for (const { level, space } of tour) {
    const floor = getLevel(tower.id, level)
    assert(
      floor && generateRooms(floor).some((r) => r.typeId === space),
      'Missing room ' + tower.id + level + ' ' + space,
    )
  }
  for (const floor of levels[tower.id]) {
    for (const r of generateRooms(floor)) {
      RoomData.parse(r)
      assert(roomTypes[r.typeId] && furniture.sets[r.furnitureSet] && !ids.has(r.id), r.id)
      assert(
        r.doors.every((d) => d.wallIndex < r.polygon.length),
        r.id,
      )
      if (r.tenantId) assert(occupants.some((t) => t.id === r.tenantId))
      ids.add(r.id)
    }
  }
}
const files = ['models', 'plans'].flatMap((dir) =>
  existsSync('public/' + dir)
    ? readdirSync('public/' + dir, { recursive: true, encoding: 'utf8' })
        .map((path) => '/' + dir + '/' + path.replaceAll('\\', '/'))
        .filter((p) => /\.(glb|svg)$/i.test(p))
    : [],
)
writeFileSync('data/assets.json', JSON.stringify(files.sort(), null, 2) + '\n')
console.log(Object.values(levels).flat().length, 'levels and', ids.size, 'rooms validated')
