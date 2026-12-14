import { levels, getTenant, levelName, roomTypes } from './building'
import { generateRooms, canEnter } from './procedural/floorLayouts'
import type { Label, Tower } from './schemas'
export type Result = {
  title: Label
  level: number
  id?: string
  tower: Tower
  color: string
  keys: string
}
const index: Result[] = []
const normalize = (s: string) => s.toLowerCase().replaceAll(/[-·]/g, ' ').trim()
export function search(query: string) {
  if (!index.length) {
    const floors = [...levels.A, ...levels.B].sort(
      (a, b) => Number(!!b.tenantId) - Number(!!a.tenantId) || b.level - a.level,
    )
    for (const f of floors) {
      const { tower, level } = f,
        tenant = getTenant(f.tenantId)
      const base = normalize(
        [
          tower,
          levelName(level),
          level,
          'floor',
          'طابق',
          f.label.en,
          f.label.ar,
          tenant?.name ?? '',
          tenant?.ar ?? '',
        ].join(' '),
      )
      index.push({ title: f.label, level, tower, color: '#e3be85', keys: base })
      for (const r of generateRooms(f).filter(canEnter)) {
        const type = roomTypes[r.typeId]
        index.push({
          title: r.name,
          level,
          tower,
          id: r.id,
          color: type.color,
          keys: normalize(
            [r.name.en, r.name.ar, r.typeId, type.categoryName.en, type.categoryName.ar, base].join(' '),
          ),
        })
      }
    }
  }
  const clean = normalize(query)
  if (!clean)
    return index.filter((r) => r.tower === 'A' && [30, 20, 12, 11, 6, 0].includes(r.level) && !r.id)
  const words = clean.split(/\s+/)
  const results: { row: Result; score: number }[] = []
  for (const row of index) {
    let score = 0
    for (const w of words) {
      if (/^\d+$/.test(w) && Number(w) === row.level) {
        score += 8
        continue
      }
      const pos = row.keys.indexOf(w)
      if (pos !== -1) {
        score += pos === 0 ? 9 : pos <= 18 ? 5 : 3
        continue
      }
      let idx = -1
      for (const c of w) {
        idx = row.keys.indexOf(c, idx + 1)
        if (idx < 0) break
      }
      if (idx < 0 || idx > 24 || w.length < 3) {
        score = -1
        break
      }
    }
    if (score >= 0)
      results.push({
        row,
        score: score + (row.title.en.toLowerCase() === clean || row.title.ar === clean ? 10 : 0),
      })
  }
  return results
    .sort((a, b) => b.score - a.score)
    .slice(0, 48)
    .map((o) => o.row)
}
