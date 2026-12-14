import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three'
import { random } from '@/lib/procedural/rng'
import { Batch } from '../Batch'

export const turn = Math.atan2(27, 25),
  baseX = 54,
  baseZ = 56
const cos = Math.cos(turn),
  sin = Math.sin(turn)
export const avenue = (x: number, z: number) =>
  [baseX + x * cos + z * sin, baseZ + z * cos - x * sin] as const
type Placement = [number, number, number, number, number, number, number]
export type Fleet = ReturnType<typeof streetscape>

// A reusable crown of curved fronds with individual leaflets. The trunk,
// pavement fixtures and vehicles use separate instance batches.
export function palmGeometry() {
  const pos: number[] = [],
    colors: number[] = []
  const rnd = random('date-palm')
  const leaf = (a: Vector3, b: Vector3, c: Vector3, color: Color) => {
    pos.push(...a.toArray(), ...b.toArray(), ...c.toArray())
    for (let j = 0; j < 3; j++) colors.push(color.r, color.g, color.b)
  }
  for (let j = 0; j < 23; j++) {
    const angle = j * 2.39996,
      s = Math.sin(angle),
      c = Math.cos(angle)
    const lift = 0.22 + (j / 22) * 1.42,
      length = (2.62 + rnd() * 0.92) * (1.16 - j * 0.023)
    const bend = 1.2 + rnd() * 0.67
    const v = (t: number) =>
      new Vector3(length * s * t, length * t * (lift - t * bend * 0.53), length * c * t)
    const col = new Color(j % 3 ? '#3d6432' : '#627d35').multiplyScalar(0.62 + rnd() * 0.7)
    for (let i = 0; i < 19; i++) {
      const u = i / 19,
        k = (i + 1) / 19,
        w = 0.37 * Math.pow(Math.sin(Math.PI * k), 0.52) + 0.063
      const a = v(u),
        b = v(k)
      for (const side of [-1, 1]) {
        const end = v(Math.min(1.045, k + 0.097)).add(
          new Vector3(c * w * side, -w * (0.59 + rnd() * 0.54), -s * w * side),
        )
        const next = v(Math.min(1.056, k + 0.144)).add(
          new Vector3(c * w * side * 0.92, -w * 0.82, -s * w * side * 0.92),
        )
        leaf(a, b, end, col)
        leaf(end, b, next, col)
      }
    }
  }
  const geom = new BufferGeometry()
  geom.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geom.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geom.computeVertexNormals()
  return geom
}

// Loft a saloon body along its length. The roof tapers into two windscreens.
export function coachwork() {
  const vertices: number[] = [],
    colors: number[] = []
  const profile = [
    [-2.31, 0.782, 0.65, 0.67],
    [-2.15, 0.91, 0.85, 0.87],
    [-1.48, 0.954, 0.9, 0.92],
    [-1.16, 0.97, 0.923, 0.96],
    [-0.57, 0.95, 0.94, 1.442],
    [-0.36, 0.94, 0.95, 1.493],
    [0.67, 0.956, 0.962, 1.47],
    [0.93, 0.954, 0.965, 1.411],
    [1.55, 0.95, 0.975, 1.018],
    [2.08, 0.921, 0.94, 0.965],
    [2.29, 0.8, 0.8, 0.82],
  ]
  const sections = profile.map(([z, w, b, h]) => [
    [-w * 0.86, 0.227, z],
    [-w, 0.419, z],
    [-w, 0.71, z],
    [-w * 0.948, b, z],
    [-w * 0.91, b + 0.024, z],
    [-w * 0.752, h - 0.037, z],
    [-w * 0.62, h, z],
    [0, h + 0.024, z],
    [w * 0.62, h, z],
    [w * 0.752, h - 0.037, z],
    [w * 0.91, b + 0.024, z],
    [w * 0.948, b, z],
    [w, 0.71, z],
    [w, 0.419, z],
    [w * 0.86, 0.227, z],
  ])
  const surface = (points: number[][], glass = false, trim = false) => {
    const color = new Color(glass ? '#405365' : trim ? '#4a4540' : '#fbfbfa')
    for (const m of [0, 1, 2, 0, 2, 3]) {
      vertices.push(...points[m])
      colors.push(color.r, color.g, color.b)
    }
  }
  for (let j = 1; j < sections.length; j++) {
    const a = sections[j - 1],
      b = sections[j]
    for (let r = 0; r < a.length - 1; r++) {
      const window = j >= 4 && j <= 8 && (r === 4 || r === 9 || ((j === 4 || j === 8) && r > 4 && r < 9))
      surface([a[r], a[r + 1], b[r + 1], b[r]], window, r === 0 || r === 13)
    }
  }
  for (const end of [sections[0], sections.at(-1)!])
    for (let j = 0; j < 7; j++) surface([end[j], end[j + 1], end[13 - j], end[14 - j]])
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

export function streetscape() {
  const structures: Placement[] = [],
    palms: Placement[] = [],
    shadows: Placement[] = [],
    cars: Placement[] = [],
    colors: string[] = []
  const b = new Batch(),
    planting = new Batch(),
    rng = random('lusail-avenue'),
    plant = random('street-gardens')
  const shadow = (x: number, z: number, width: number, depth: number, yaw = 0) =>
    shadows.push([x, -0.073, z, width, depth, 1, yaw])
  function palm(x: number, z: number, scale: number, yaw = 0) {
    b.at(x, 0, z, yaw, scale)
    b.add('round', '#b6aa94', 0, 0.17, 0, 2.13, 0.49, 2.13)
    b.add('round', '#524838', 0, 0.43, 0, 1.99, 0.08, 1.99)
    b.add('round', '#7d5b40', 0, 3.92, 0, 0.342, 7, 0.342)
    for (let j = 0; j < 12; j++) b.add('round', '#604633', 0, 1 + j * 0.515, 0, 0.365, 0.082, 0.364)
    b.add('round', '#584a2e', 0, 7.18, 0, 0.51, 0.38, 0.51)
    for (let j = 0; j < 11; j++)
      b.add(
        'cone',
        j % 2 ? '#527132' : '#3b5728',
        Math.cos(j * 2.4) * 0.61,
        0.61,
        Math.sin(j * 2.4) * 0.61,
        0.32,
        0.78,
        0.33,
        [(rng() - 0.5) * 1.3, 0, (rng() - 0.5) * 1.3],
      )
    palms.push([x, 7.27 * scale, z, scale, scale, scale, rng() * 6])
    shadow(x, z, 4, 3)
    shadow(x - 2.04 * scale, z + 1.55 * scale, 0.61, 8.58, -0.926)
  }
  function lamp(x: number, z: number, yaw: number) {
    b.at(x, 0, z, yaw)
    b.add('round', '#555457', 0, 0.37, 0, 0.31, 0.95, 0.31)
    b.add('round', '#656a6c', 0, 4.55, 0, 0.135, 9.14, 0.135)
    b.box('#666966', 0.51, 9.49, 0, 1.42, 0.118, 0.108, [0, 0, 0.68])
    b.box('#70716f', 1.74, 9.94, 0, 1.53, 0.119, 0.24)
    b.add('glow', '#ffe2b4', 1.97, 9.86, 0, 1.08, 0.052, 0.21)
    shadow(x, z, 0.93, 0.94)
  }
  function car(x: number, z: number, yaw: number, index: number) {
    const tint = [
      '#ebebea',
      '#595d62',
      '#edefee',
      '#f7f7f6',
      '#8f2d21',
      '#343b4b',
      '#e8d8bf',
      '#8a939d',
    ][index % 8]
    const scale = 0.92 + rng() * 0.13
    cars.push([x, -0.092 + 0.007 * scale, z, scale, scale, scale, yaw])
    colors.push(tint)
  }
  // Two lanes per direction, a marked pedestrian crossing and taxi lay-bys.
  for (const side of [-1, 1]) {
    b.at(0, 0, 0)
    for (const [a, d] of side < 0
      ? [[0, 660]]
      : [
          [-142, 370],
          [201, 250],
        ]) {
      b.box('#c9c1b4', a, 0.001, 48 + side * 8.49, d, 0.158, 0.31)
    }
    for (let j = 0; j < 15; j++) {
      const [x, z] = avenue(side * 8.49, 19 + 12 * j)
      b.at(x, 0, z, turn)
      b.box('#d0c7b8', 0, 0.01, 0, 0.33, 0.195, 11.99)
      // Leave a clear sight line from the central crossing up to the towers.
      if (j % 2 === 0 && j < 11 && j !== 6) {
        const [px, pz] = avenue(side * 10.61, 19 + 12 * j)
        palm(px, pz, 0.89 + rng() * 0.44)
        const [lx, lz] = avenue(side * 9.18, 25 + 12 * j)
        lamp(lx, lz, side < 0 ? turn : turn + Math.PI)
      }
    }
    for (let j = 0; j < 6; j++) {
      const [x, z] = avenue(side * 6.24, [18, 37, 52, 76, 94, 129][j] + (side > 0 ? 7 : 0))
      car(x, z, side > 0 ? turn : turn + Math.PI, j + (side < 0 ? 0 : 2))
    }
    for (let j = 0; j < 9; j++) {
      const [x, z] = avenue(side * (32 + rng() * 8), 30 + j * 19)
      const h = 4.8 + Math.floor(rng() * 2.61) * 3.68
      structures.push([x, h / 2 - 0.07, z, 18 + rng() * 7, h, 15.4, turn])
    }
  }
  for (let i = -8; i <= 8; i++) {
    const x = i * 11
    if (Math.abs(Math.abs(x) - 28) > 4.8) palm(x, 34, 0.78 + rng() * 0.31)
    if (i % 2 === 0 && Math.abs(Math.abs(x) - 28) > 6) lamp(x, 38.7, -Math.PI / 2)
  }
  for (let i = 0; i < 93; i++) {
    const a = i * 2.39996,
      r = 137 + rng() * 130
    const h = 13 + Math.pow(rng(), 2) * 64,
      x = Math.sin(a) * r,
      z = Math.cos(a) * r
    if (Math.abs(z - 48) < 27 || (z > 20 && Math.abs((x - baseX) * cos - (z - baseZ) * sin) < 72))
      continue
    const w = 13 + rng() * 17
    structures.push([x, h * 0.5, z, w, h, 18, a], [x, h + 1.49, z, w * 0.64, 3, 14, a])
  }
  function bed(x: number, z: number, yaw: number, length: number) {
    planting.at(x, 0, z, yaw)
    planting.box('#b8a690', 0, 0.178, 0, 1.36, 0.54, length)
    planting.box('#635a4c', 0, 0.451, 0, 1.2, 0.05, length - 0.18)
    planting.box('#756757', 0, 0.131, 0, 1.387, 0.07, length + 0.02)
    for (let i = 0; i < length * 6; i++) {
      const d = plant() * 0.32 + 0.44
      planting.add(
        'leaf',
        ['#3f6024', '#668543', '#708545', '#4e702d'][i % 4],
        plant() * 0.96 - 0.48,
        0.82,
        plant() * (length - 0.34) - length / 2 + 0.17,
        d,
        0.55 + plant() * 0.75,
        d,
        [(plant() - 0.5) * 1.1, plant() * 3, (plant() - 0.5) * 1.1],
      )
    }
    shadow(x, z, 3.15, length * 1.65, yaw)
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const [x, z] = avenue(side * 10.22, 32 + k * 24)
      bed(x, z, turn, 12.8)
    }
    for (const x of [7.5, 15.8, 41.59, 51.8]) bed(side * x, 33.5, Math.PI / 2, 6.5)
    for (let i = 0; i < 7; i++) {
      const [x, z] = avenue(side * 17.5, 15 + i * 21)
      palm(x, z, 0.64 + rng() * 0.4)
    }
  }
  // A retail arcade and shaded footpath opposite the entrance. Keep the
  // avenue clear for the camera and the turning lanes at the junction.
  for (let j = 0; j < 8; j++) {
    const x = 12 - j * 24,
      h = [12.8, 8.3, 17.6, 13, 14.8, 20, 8.25, 16.7][j]
    structures.push([x, h * 0.5, 79, 22.6, h, 19, 0])
    b.at(x, 0, 69.5)
    b.box('#bdac93', 0, 3.9, -1.32, 22.8, 0.38, 3.2)
    b.box('#685e51', 0, 3.68, -1.32, 22.7, 0.09, 3.12)
    for (let n = -2; n <= 2; n++) {
      const dx = 4.69 * n
      b.box('#c6bda6', dx, 1.86, -2.49, 0.48, 3.82, 0.48)
      b.box('#6c6354', dx, 0.18, -2.49, 0.63, 0.54, 0.66)
      b.add('glow', '#ffecaf', dx, 3.58, -1.1, 2.48, 0.05, 0.07)
    }
    if (j % 2 === 0) structures.push([x, (h + 16) * 0.5, 84, 15.6, h + 16, 12, 0])
    for (const offset of [-6, 6]) {
      palm(x + offset, 61.2, 0.85 + plant() * 0.23)
      bed(x + offset + 4, 61.2, Math.PI / 2, 4.8)
    }
    lamp(x - 1, 58.75, Math.PI / 2)
    shadow(x, 68.63, 36, 10.3)
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const x = side * (98 + k * 14)
      palm(x, 34.4, 0.89 + plant() * 0.23)
      bed(x - 6, 34.5, Math.PI / 2, 6.8)
      if (k % 2 === 1) lamp(x, 38.3, -Math.PI / 2)
    }
    // Fine groundcover and flowering sprays break up the hedges.
    for (const cx of [7.5, 15.8, 41.59, 51.8]) {
      planting.at(cx * side, 0, 34.02)
      for (let k = 0; k < 80; k++) {
        const x = plant() * 6.27 - 3.13,
          y = 0.58 + plant() * 0.29
        planting.add('cone', '#687331', x, y, 0.08, 0.14, 0.39, 0.153, [0.54, 0, (plant() - 0.5) * 1.37])
        if (k % 3 === 0)
          planting.add('leaf', k % 2 ? '#dc7279' : '#ffcab9', x, y + 0.14, 0.15, 0.136, 0.102, 0.144)
      }
    }
  }
  // Shaded timber benches, steel collars and low path lights on the plaza.
  for (const side of [-1, 1]) {
    for (const cx of [6.4, 16.1, 40.65, 50.9]) {
      const x = side * cx
      b.at(x, 0, 34.82, 0)
      for (const offset of [-0.87, 0.87]) {
        b.box('#323738', offset, 0.15, 0, 0.092, 0.49, 0.57)
        b.box('#555856', offset, 0.56, -0.256, 0.068, 0.59, 0.074)
        b.box('#343432', offset, 0.4, 0.04, 0.08, 0.06, 0.61)
      }
      for (let j = 0; j < 6; j++)
        b.box(j % 2 ? '#a77041' : '#875534', 0, 0.422, j * 0.096 - 0.224, 2.32, 0.05, 0.082)
      for (let j = 0; j < 3; j++) b.box('#91552f', 0, 0.546 + j * 0.122, -0.268, 2.32, 0.107, 0.052)
      shadow(x, 34.8, 4.2, 1.46)
    }
    for (let j = 0; j < 23; j++) {
      const x = side * (1.8 + j * 2.45)
      if (Math.abs(x - 28) < 4.75 || Math.abs(x - 44) < 0.89) continue
      b.at(x, 0, 39.08)
      b.add('round', '#414140', 0, 0.292, 0, 0.178, 0.752, 0.178)
      b.add('round', '#b79c68', 0, 0.658, 0, 0.184, 0.053, 0.184)
      b.add('glow', '#fff4cf', 0, 0.583, 0, 0.18, 0.056, 0.18)
      shadow(x, 39.08, 0.56, 0.55)
    }
    for (const edge of [20.8, 35.2]) {
      b.at(side * edge, 0, 31.78)
      b.box('#40372f', 0, 0.37, 0, 1.04, 0.91, 1.06)
      b.box('#b29668', 0, 0.81, 0, 1.08, 0.064, 1.09)
      for (let i = 0; i < 54; i++) {
        const a = i * 2.4,
          r = 0.45 * plant()
        b.add(
          'leaf',
          i % 3 ? '#4c652c' : '#8b9846',
          Math.cos(a) * r,
          0.93 + plant() * 0.39,
          Math.sin(a) * r,
          0.149,
          0.82,
          0.134,
          [Math.sin(a) * 0.85, 0, -Math.cos(a) * 0.85],
        )
      }
      shadow(side * edge, 31.78, 2.33, 2.37)
    }
  }
  // Keep the road clear beyond the junction. Step back the upper floors
  // and cap the neighbouring buildings with parapets and roof equipment.
  const skyline = random('marina-roofs')
  for (const [x, y, z, w, h, d, yaw] of structures) {
    if (h < 4) continue
    b.at(x, y + h / 2, z, yaw)
    const setback = skyline() * 0.23 + 0.43
    b.box('#acb3b0', 0, 0.13, 0, w + 0.34, 0.36, d + 0.31)
    b.box('#777f80', 0, 0.98, 0, w * setback, 1.5, d * 0.57)
    for (const end of [-1, 1]) {
      b.box('#a8a298', 0, 0.53, end * (d * 0.5 - 0.1), w, 0.69, 0.21)
      b.box('#e0d3b8', end * (w * 0.5 - 0.1), 0.53, 0, 0.22, 0.68, d)
    }
    if (h > 21) b.add('round', '#b8b6b2', w * 0.21, 3.76, 0, 0.122, 6.6, 0.122)
  }
  return { b, planting, palms, structures, shadows, cars, colors }
}
