import { mkdirSync, writeFileSync } from 'node:fs'
import { register } from 'tsx/esm/api'
register()
const { levels } = await import('../lib/building.ts')
const { generateRooms } = await import('../lib/procedural/floorLayouts.ts')
mkdirSync('out/data', { recursive: true })
for (const [id, rows] of Object.entries(levels)) {
  const floors = rows.map((f) => ({ ...f, rooms: generateRooms(f) }))
  writeFileSync('out/data/floors.' + id + '.json', JSON.stringify({ tower: id, floors }, null, 2))
  console.log(id, floors.length, 'floors expanded in out/data')
}
