import type { Point } from '../schemas'
export const area = (points: Point[]) =>
  Math.abs(
    points.reduce((s, [x, z], i) => {
      const [a, b] = points[(i + 1) % points.length]
      return s + x * b - a * z
    }, 0) / 2,
  )
export function bounds(points: Point[]) {
  const x = points.map((p) => p[0]),
    z = points.map((p) => p[1])
  const x0 = Math.min(...x),
    x1 = Math.max(...x),
    z0 = Math.min(...z),
    z1 = Math.max(...z)
  return { x0, x1, z0, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 }
}
export function inside(px: number, pz: number, points: Point[]) {
  let result = false
  points.forEach(([x, z], i) => {
    const [a, b] = points[(i + 1) % points.length]
    if (z > pz !== b > pz && px < ((a - x) * (pz - z)) / (b - z) + x) result = !result
  })
  return result
}
export const rect = (x0: number, z0: number, x1: number, z1: number): Point[] => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
]
export function clipCorners(p: Point[], halfX: number, halfZ: number, r: number) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (let i = 1; i < 6; i++) {
        const angle = (i * Math.PI) / 12,
          c = Math.cos(angle),
          s = Math.sin(angle)
        const distance = ([x, z]: Point) => (x * sx - halfX + r) * c + (z * sz - halfZ + r) * s - r
        p = p.flatMap((a, j) => {
          const b = p[(j + 1) % p.length],
            u = distance(a),
            v = distance(b),
            out: Point[] = u <= 0 ? [a] : []
          if (u > 0 !== v > 0)
            out.push([a[0] + ((b[0] - a[0]) * u) / (u - v), a[1] + ((b[1] - a[1]) * u) / (u - v)])
          return out
        })
      }
  return p
}
