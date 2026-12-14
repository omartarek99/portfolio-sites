import {
  Color,
  BufferAttribute,
  Shape,
  Path,
  ExtrudeGeometry,
  BufferGeometry,
  Float32BufferAttribute,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { elevation, height, building } from '@/lib/building'
import type { Config } from '@/lib/schemas'
import { Batch } from '../Batch'
import { random } from '@/lib/procedural/rng'
import { CurtainWall } from './curtainWall'

// The ends cantilever sideways. The front plane stays fixed at the actual
// window positions so changing a setback cannot displace an interior.
const slate = '#727b83',
  silver = '#e1e5e5',
  orange = '#ff992b',
  red = '#ca202b',
  yellow = '#ffd019'
// From the roof down, three glazed storeys beneath the maintenance
// pergola, then alternating three-storey links and four-storey bays.
// The two upper bays cantilever in opposite directions on each tower.
type Tier = [start: number, finish: string, shift: number, overhang: number]
const tiers: Record<'A' | 'B', Tier[]> = {
  A: [
    [2, slate, 0, 0],
    [4, slate, 3.6, 0],
    [8, slate, 0, 0],
    [11, red, -1.05, 0.3],
    [15, slate, 0, 0],
    [18, orange, 0.45, 0],
    [22, slate, 0, 0],
    [25, yellow, 4.05, 0.1],
    [29, slate, 0, 0],
    [32, silver, -3.96, 0.2],
  ],
  B: [
    [2, slate, 0, 0],
    [4, slate, -3.6, 0],
    [8, slate, 0, 0],
    [11, silver, 1.05, 0.3],
    [15, slate, 0, 0],
    [18, yellow, 0.26, 0],
    [22, slate, 0, 0],
    [25, orange, -4.05, 0.1],
    [29, slate, 0, 0],
    [32, red, 3.96, 0.2],
  ],
}

// Side and rear setbacks above the podium keep the silhouettes separate
// from street level. Neither the street-facing glass nor the room moves.
export function envelope(t: Config) {
  const { width, depth } = t.footprint
  const setback = 8.35
  return {
    x: t.position[0],
    z: t.position[2] + setback / 2,
    width: width - 9.3,
    depth: depth - setback,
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
    const cr = 1.64,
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
    glass = new CurtainWall()
  const rail = new Batch(),
    rng = random('terraces' + t.id)
  // Fine branching crowns give the stepped edges a broken silhouette
  // against the sky. Batch all the leaves on this tower into one draw.
  const leaves: number[] = [],
    pigments: number[] = []
  function tree(x: number, y: number, z: number, scale: number) {
    rail.box('#665038', x, y + 0.57 * scale, z, 0.091, 1.19 * scale, 0.096)
    const col = new Color()
    for (let j = 0; j < 16; j++) {
      const a = j * 2.4,
        r = (0.37 + rng() * 0.76) * scale,
        dx = Math.sin(a) * r,
        dz = Math.cos(a) * r,
        lift = (0.55 + rng() * 0.88) * scale
      rail.box(
        '#775438',
        x + dx * 0.5,
        y + 0.83 * scale + lift * 0.5,
        z + dz * 0.5,
        0.044,
        Math.hypot(r, lift),
        0.041,
        [Math.atan2(dz, lift), 0, -Math.atan2(dx, Math.hypot(dz, lift))],
      )
      for (let k = 0; k < 32; k++) {
        const px = x + dx + scale * (rng() - 0.5) * 0.79,
          py = y + 0.85 * scale + lift + scale * (rng() - 0.5) * 0.62,
          pz = z + dz + scale * (rng() - 0.5) * 0.79
        const t = rng() * Math.PI * 2,
          w = scale * (0.053 + 0.136 * rng())
        const vx = Math.cos(t) * w,
          vz = Math.sin(t) * w
        leaves.push(px - vx, py, pz - vz, px + vx, py + 0.06, pz + vz, px + vz, py + w * 1.5, pz - vx)
        col.set(['#59652e', '#8e8036', '#9b5926', '#6b772b', '#879a3e'][Math.floor(rng() * 5)])
        col.multiplyScalar(0.53 + rng() * 1.05)
        for (let m = 0; m < 3; m++) pigments.push(col.r, col.g, col.b)
      }
    }
  }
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
    bayDepth = depth,
  ) {
    const part = rounded(w, d, r, h, edge, bayWidth ? [bayWidth, bayDepth] : undefined).translate(
      x,
      y,
      0,
    )
    const n = part.getAttribute('normal'),
      p = part.getAttribute('position'),
      c = new Color(color),
      colors = new Float32Array(n.count * 3)
    for (let i = 0; i < n.count; i++) {
      // Keep a constant radius through the chamfer. ExtrudeGeometry's
      // flat normals otherwise break a reflected highlight into stripes.
      const px = p.getX(i) - x,
        pz = p.getZ(i)
      const vx = Math.max(0, Math.abs(px) - w / 2 + r) * Math.sign(px)
      const vz = Math.max(0, Math.abs(pz) - d / 2 + r) * Math.sign(pz)
      const ny = n.getY(i),
        length = Math.hypot(vx, vz),
        horizontal = Math.sqrt(Math.max(0, 1 - ny * ny))
      if (length > r - 0.1 && horizontal > 0.01)
        n.setXYZ(i, (vx * horizontal) / length, ny, (vz * horizontal) / length)
      const k = ny < -0.98 ? (length > r - 0.13 ? 1 : 0.42) : ny > 0.02 ? 1.18 : 1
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
      lip = deck ? 1.16 : 0.95
    const below = tierAt(t, i - 1)
    // The hole through a cantilever must fit inside both outlines. Carry
    // the soffit back to the glass below even at the largest lateral step.
    const clearWidth = deck
      ? Math.min(w, width + below.extension - 2 * Math.abs(shift - below.shift)) - 0.18
      : w
    if (deck) {
      glass.tier(
        w,
        depth,
        shift,
        y,
        end - 1.16,
        t.id,
        tiers[t.id].length - 1 - tiers[t.id].findIndex(([start]) => start === i),
      )
      // Close the ledge over the lower tier wherever the next one
      // steps back. Keep the street-facing edge behind the window line.
      band(
        w - 0.06,
        depth - 0.06,
        1.64,
        1.16,
        shift,
        end - 1.17,
        tierAt(t, next).paint,
        0,
        w - 9.2,
        depth - 0.84,
      )
    }
    const thickness = deck ? 1.29 : 1.02
    band(
      w + lip,
      depth + lip,
      1.64 + lip / 2,
      thickness,
      shift,
      y + 0.101 - thickness,
      paint,
      0.046,
      clearWidth,
      depth - (deck ? 0.18 : 0),
    )
    band(w + lip - 0.075, depth + lip - 0.075, 1.6 + lip / 2, 0.058, shift, y + 0.105, '#adc1c8', 0, w)
    if (deck) {
      band(
        w + lip - 0.5,
        depth + lip - 0.5,
        1.97,
        0.13,
        shift,
        y - 0.02 - thickness,
        paint,
        0,
        clearWidth,
        depth - 0.18,
      )
      // Keep the projecting upper storeys bare. The planting and
      // guardrails sit on the larger podium below the offices.
      if (i !== building.podium.levels) continue
      for (const side of [-1, 1]) {
        const x = shift + side * (w / 2 - 2.55),
          z = depth / 2 + 2.46
        rail.box('#56575a', x, y + 0.42, z, 3.04, 0.55, 0.77)
        for (const post of [-1, 0, 1])
          rail.box('#4c4846', x + post * 1.5, y + 0.85, z + 0.43, 0.046, 1.22, 0.05)
        for (const line of [0.72, 1.06, 1.44])
          rail.box('#938779', x, y + line, z + 0.43, 3.18, 0.044, 0.04)
        tree(x - 0.52, y + 0.65, z, 0.88 + rng() * 0.23)
        tree(x + 0.69, y + 0.65, z, 0.56 + rng() * 0.32)
      }
    }
  }
  const { shift, paint, extension } = tierAt(t, t.aboveGroundFloors)
  const w = width + extension
  band(w + 0.95, depth + 0.95, 2.12, 1.32, shift, roof - 1.18, paint)
  // A recessed service core behind a two-layer open steel cage.
  band(w - 8, depth - 8, 0.46, 3.46, shift, roof + 0.12, '#a0abb0')
  for (let j = 0; j < 4; j++) {
    rail.at(shift, 0, 0, (j * Math.PI) / 2)
    const span = (j % 2 ? depth : w) / 2 - 1.46,
      z = (j % 2 ? w : depth) / 2
    for (let m = -8; m <= 8; m++) {
      const u = (m * span) / 8
      rail.box('#bdc7cb', u, roof + 2.12, z - 0.12, m % 4 ? 0.1 : 0.25, 4.02, 0.16)
      rail.box('#383f48', u, roof + 3.83, z - 1.96, 0.19, 0.29, 4.12)
      if (m % 4 === 0) {
        rail.box('#424852', u, roof + 2.06, z - 1.41, 0.42, 4.1, 0.54)
      }
    }
    for (let m = 0; m < 8; m++) {
      rail.box('#95a8b1', 0, roof + 0.45 + m * 0.45, z - 0.17, span * 2, 0.064, 0.078)
      rail.box('#56626c', 0, roof + 0.65 + m * 0.34, z - 3.99, span * 2 - 7, 0.16, 0.22)
    }
  }
  band(w + 1.1, depth + 1.1, 2.14, 1.01, shift, roof + 4.02, paint, 0.052, w - 3.4, depth - 3.4)
  band(w + 0.96, depth + 0.96, 2.07, 0.07, shift, roof + 5.04, '#cbd3d6', 0, w - 3.4, depth - 3.4)
  // The two façade access rigs in the photograph are parked at different
  // angles, one folded along the parapet, the other raised above the corner.
  const raised = t.id === 'B'
  rail.at(shift + 9.7, roof + 5.06, 10.2, raised ? 0.89 : 0.61)
  const angle = raised ? 0.54 : -0.12
  const reach = raised ? 7.35 : 10.1
  const end = reach * Math.cos(angle),
    lift = reach * Math.sin(angle)
  rail.box('#888f92', 0, 0.58, 0, 0.86, 1.36, 0.9)
  rail.box('#c1cacf', -0.94, 1.18, 0, 1.29, 1.24, 1.34)
  for (const side of [-1, 1]) {
    rail.box('#82898a', end / 2, 1.34 + lift / 2, side * 0.3, reach, 0.32, 0.21, [0, 0, angle])
    rail.box('#ebeff0', end / 2, 1.68 + lift / 2, side * 0.3, reach, 0.1, 0.12, [0, 0, angle])
    rail.box('#50585e', end, (1.12 + lift) / 2, side * 0.39, 0.052, 1.6 + lift, 0.052)
  }
  for (let i = 0; i <= 7; i++)
    rail.box('#626d71', (end * i) / 7, 1.53 + (lift * i) / 7, 0, 0.13, 0.45, 0.73, [0, 0, angle])
  rail.box('#b5bdc2', end, 1.57 + lift, 0, 0.58, 0.78, 1.04)
  const merge = (parts: BufferGeometry[]) => {
    const g = mergeGeometries(parts, false)
    for (const part of parts) part.dispose()
    return g
  }
  const foliage = new BufferGeometry()
  foliage.setAttribute('position', new Float32BufferAttribute(leaves, 3))
  foliage.setAttribute('color', new Float32BufferAttribute(pigments, 3))
  foliage.computeVertexNormals()
  return { glass: glass.geometry(), concrete: merge(concrete), rail, foliage }
}
