import { Color, BufferAttribute, Shape, Path, ExtrudeGeometry, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { elevation, height, building } from '@/lib/building'
import type { Config } from '@/lib/schemas'
import { Batch } from '../Batch'
import { random } from '@/lib/procedural/rng'

// The ends cantilever sideways. The front plane stays fixed at the actual
// window positions so changing a setback cannot displace an interior.
const slate = '#788390',
  silver = '#acb3bf',
  lime = '#abcb26',
  red = '#ca3528',
  yellow = '#f7d460'
type Tier = [start: number, finish: string, shift: number, overhang: number]
const tiers: Record<'A' | 'B', Tier[]> = {
  A: [
    [2, slate, 0, 0],
    [6, red, 1.05, 1.6],
    [11, slate, 0, 0],
    [15, yellow, -1.2, 1.6],
    [20, slate, 0.18, 0],
    [24, lime, 0.85, 1.32],
    [29, slate, -0.3, 0],
    [32, silver, 0.4, 0.88],
  ],
  B: [
    [2, silver, 0, 0],
    [7, slate, 0.12, 0],
    [12, lime, -1.05, 1.45],
    [17, slate, 0, 0],
    [21, yellow, 1.12, 1.64],
    [26, slate, 0, 0],
    [30, red, -0.74, 0.86],
  ],
}

// Side and rear setbacks above the podium keep the silhouettes separate
// from street level. Neither the street-facing glass nor the room moves.
export function envelope(t: Config) {
  const { width, depth } = t.footprint
  return {
    x: t.position[0] + (t.id === 'A' ? -3.36 : 3.36),
    z: t.position[2] + 2,
    width: width - 2,
    depth: depth - 4,
  }
}

export function tierAt(t: Config, level: number) {
  const bands = tiers[t.id]
  let i = 0
  while (i + 1 < bands.length && level >= bands[i + 1][0]) i++
  const [first, paint, shift, extension] = bands[i]
  return { first, paint, shift, extension, next: bands[i + 1]?.[0] ?? t.aboveGroundFloors + 1 }
}

// True round radii and a shallow bevel for glints along the concrete fascia.
function rounded(w: number, d: number, r: number, h: number, edge: number, inner?: [number, number]) {
  const x = w / 2 - r,
    z = d / 2 - r,
    s = new Shape()
  s.moveTo(-x, -d / 2)
  s.absarc(x, -z, r, -Math.PI / 2, 0, false)
  s.absarc(x, z, r, 0, Math.PI / 2, false)
  s.absarc(-x, z, r, Math.PI / 2, Math.PI, false)
  s.absarc(-x, -z, r, Math.PI, Math.PI * 1.5, false)
  s.closePath()
  if (inner) {
    // Form a continuous external ring, leaving the complete room volume
    // open behind the window, including the ceiling and finished floor.
    const cr = 2.65,
      x = inner[0] / 2 - cr,
      z = inner[1] / 2 - cr,
      hole = new Path()
    hole.moveTo(-x, -z - cr)
    hole.absarc(-x, -z, cr, -Math.PI / 2, -Math.PI, true)
    hole.absarc(-x, z, cr, Math.PI, Math.PI / 2, true)
    hole.absarc(x, z, cr, Math.PI / 2, 0, true)
    hole.absarc(x, -z, cr, 0, -Math.PI / 2, true)
    hole.closePath()
    s.holes.push(hole)
  }
  return new ExtrudeGeometry(s, {
    depth: h,
    bevelEnabled: edge > 0,
    bevelSize: edge,
    bevelThickness: edge,
    bevelSegments: 1,
    curveSegments: 5,
  }).rotateX(-Math.PI / 2)
}

export function buildSkin(t: Config) {
  const concrete: BufferGeometry[] = [],
    glass: BufferGeometry[] = []
  const rail = new Batch(),
    foliage = new Batch(),
    rng = random('terraces' + t.id)
  const { width, depth } = envelope(t),
    roof = height(t)
  function band(
    w: number,
    d: number,
    r: number,
    h: number,
    x: number,
    y: number,
    color: string,
    edge = 0.046,
    bayWidth?: number,
  ) {
    const part = rounded(w, d, r, h, edge, bayWidth ? [bayWidth, depth] : undefined).translate(x, y, 0)
    const n = part.getAttribute('normal'),
      c = new Color(color),
      colors = new Float32Array(n.count * 3)
    for (let i = 0; i < n.count; i++) {
      const ny = n.getY(i),
        k = ny < -0.98 ? 0.36 : ny < -0.3 ? 0.69 : ny > 0.02 ? 1.38 : 1
      colors.set([c.r * k, c.g * k, c.b * k], i * 3)
    }
    part.setAttribute('color', new BufferAttribute(colors, 3))
    concrete.push(part)
  }
  for (let i = building.podium.levels; i <= t.aboveGroundFloors; i++) {
    const { first, next, paint, shift, extension } = tierAt(t, i)
    const y = elevation(t, i),
      end = elevation(t, next)
    const deck = i === first
    const w = width + extension,
      lip = deck ? 2.45 : 1.08
    if (deck) {
      glass.push(rounded(w, depth, 2.65, end - y, 0).translate(shift, y, 0))
    }
    const thickness = deck ? 1.14 : 0.96
    band(
      w + lip,
      depth + lip,
      deck ? 3.4 : 2.99,
      thickness,
      shift,
      y + 0.101 - thickness,
      paint,
      0.046,
      w,
    )
    band(
      w + lip - 0.075,
      depth + lip - 0.075,
      deck ? 3.36 : 2.95,
      0.058,
      shift,
      y + 0.105,
      '#a4a2a0',
      0,
      w,
    )
    if (deck) {
      band(w + lip - 0.5, depth + lip - 0.5, 3.12, 0.17, shift, y - 0.064 - thickness, '#444343', 0, w)
      // Ledges widen at the colour changes, with little planted balconies
      // and thin steel handrails away from the central window bays.
      for (const side of [-1, 1]) {
        const x = shift + side * (w / 2 - 3.42),
          z = depth / 2 + 0.67
        rail.box('#56575a', x, y + 0.49, z, 3.04, 0.43, 0.77)
        for (const post of [-1, 0, 1])
          rail.box('#4c4846', x + post * 1.5, y + 0.85, z + 0.43, 0.046, 1.22, 0.05)
        for (const line of [0.72, 1.06, 1.44])
          rail.box('#938779', x, y + line, z + 0.43, 3.18, 0.044, 0.04)
        for (let j = 0; j < 3; j++) {
          const tx = x - 1 + j,
            high = 0.62 + rng() * 1.55
          rail.box('#624539', tx, y + 0.64 + high * 0.41, z, 0.093, high, 0.086)
          for (let k = 0; k < 7; k++)
            foliage.add(
              'leaf',
              k % 2 ? '#768246' : '#485a28',
              tx + rng() * 0.93 - 0.46,
              y + 0.38 + high + rng() * 0.62,
              z + rng() * 0.56 - 0.28,
              0.52 + rng() * 0.58,
              0.74 + rng() * 0.67,
              0.72,
              [(rng() - 0.5) * 0.7, rng() * 4, (rng() - 0.5) * 0.86],
            )
        }
      }
    }
  }
  const { shift, paint, extension } = tierAt(t, t.aboveGroundFloors)
  const w = width + extension
  band(w + 1.6, depth + 1.6, 3.18, 1.12, shift, roof - 0.94, paint)
  band(w - 5.6, depth - 5.6, 2.32, 2.32, shift, roof + 0.2, '#3f4855')
  for (let j = 0; j < 4; j++) {
    rail.at(shift, 0, 0, (j * Math.PI) / 2)
    const span = (j % 2 ? depth : w) / 2 - 2.5,
      z = (j % 2 ? w : depth) / 2
    for (let m = 0; m <= 10; m++) {
      rail.box('#434b53', -span + (m * span) / 5, roof + 1.51, z - 0.22, 0.17, 2.78, 0.16)
    }
    for (let m = 0; m < 5; m++)
      rail.box('#656466', 0, roof + 0.56 + 0.37 * m, z - 0.08, span * 2, 0.065, 0.083)
    rail.add('glow', '#ffd391', 0, roof + 2.76, z - 0.07, span * 2, 0.052, 0.087)
  }
  band(w + 2.2, depth + 2.2, 3.18, 1.27, shift, roof + 2.82, paint, 0.075)
  band(w + 1.62, depth + 1.62, 3.11, 0.095, shift, roof + 4.09, '#bdc0bd', 0)
  const merge = (parts: BufferGeometry[]) => {
    const g = mergeGeometries(parts, false)
    for (const part of parts) part.dispose()
    return g
  }
  return { glass: merge(glass), concrete: merge(concrete), rail, foliage }
}
