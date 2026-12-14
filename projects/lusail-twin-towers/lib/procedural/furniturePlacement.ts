import { building, furniture } from '../building'
import type { Room } from '../schemas'
import { bounds, inside } from './polygon'

export function placeFurniture(room: Room) {
  const items: { itemId: string; x: number; z: number; rotation: number; scale: number }[] = []
  const b = bounds(room.polygon),
    wall = room.doors[0].wallIndex
  const a = room.polygon[wall],
    end = room.polygon[(wall + 1) % room.polygon.length]
  const angle = Math.atan2(end[1] - a[1], a[0] - end[0])
  const sin = Math.sin(angle),
    cos = Math.cos(angle)
  const w = Math.abs(cos) > 0.7 ? b.w : b.d,
    d = w === b.w ? b.d : b.w
  const defs = furniture.sets[room.furnitureSet]
  const has = (rule: string) => defs.some((q) => q.rule === rule)
  const x0 = -w / 2 + (has('left') ? 1.45 : 0.33),
    x1 = w / 2 - (has('right') ? 1.45 : 0.33)
  const z0 = -d / 2 + (has('windowBar') ? 1.6 : 0.28),
    z1 = d / 2 - (has('front') ? 2.2 : 0.56)
  for (const { itemId, rule, rows, cols } of defs) {
    const spec = furniture.items[itemId],
      [fw, fd] = spec.footprint
    const count = itemId === 'lift' ? Math.ceil(building.elevators / 2) : cols
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < count; j++) {
        if (itemId === 'lift' && i * count + j >= building.elevators) continue
        let x = 0,
          z = 0,
          turn = 0
        let sw = (x1 - x0) / count,
          sd = (z1 - z0) / rows
        if (rule === 'grid') {
          x = x0 + sw * (j + 0.5)
          z = z0 + sd * (i + 0.5)
          if (itemId === 'lift' && i === 0) turn = Math.PI
        } else if (rule === 'left' || rule === 'right') {
          const sign = rule === 'left' ? -1 : 1
          turn = (-sign * Math.PI) / 2
          sw = d * 0.7
          sd = w * 0.3
          x = sign * Math.max(0.2, w / 2 - fd * 0.5 - 0.26)
        } else if (rule === 'corner') {
          x = w / 2 - 0.73
          z = d / 2 - 0.73
          sw = sd = 0.73
        } else {
          const sign = rule === 'front' ? 1 : -1
          sw = (w - 0.55) / count
          sd = d * 0.44
          x = (j + 0.5 - count / 2) * sw
          z = sign * (d / 2 - fd * 0.52 - 0.23)
          if (sign === 1) turn = Math.PI
        }
        const scale = Math.min(1, sw / (fw + 0.05), sd / (fd + 0.05))
        if (scale < 0.15) continue
        const X = b.x + cos * x + sin * z,
          Z = b.z - sin * x + cos * z
        const fits = [-1, 1].every((u) =>
          [-1, 1].every((v) => {
            const A = angle + turn
            return inside(
              X + (u * fw * Math.cos(A) + v * fd * Math.sin(A)) * scale * 0.5,
              Z + (v * fd * Math.cos(A) - u * fw * Math.sin(A)) * scale * 0.5,
              room.polygon,
            )
          }),
        )
        if (fits) items.push({ itemId, x: X, z: Z, rotation: angle + turn, scale })
      }
  }
  return items
}
