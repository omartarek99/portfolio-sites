import { roomDimensions } from '@/lib/visits'
import type { Space, Tower } from '@/lib/schemas'
import { random } from '@/lib/procedural/rng'
import { Batch } from '../Batch'

const ivory = '#f3e4cf',
  sand = '#ccb094',
  gold = '#cb9859',
  brass = '#8e6a42',
  ink = '#1b2229',
  dark = '#252328',
  oak = '#915934',
  walnut = '#543325',
  blue = '#244a51',
  white = '#fff4d8'
export type Sign = {
  x: number
  y: number
  z: number
  width: number
  yaw: number
  text: string
  kind: 'name' | 'print' | 'screen'
}
export type Shadow = [number, number, number, number, number]
export function fitOut(space: Space, tower: Tower) {
  const dimensions = roomDimensions[space],
    [w, h, d] = dimensions
  const b = new Batch(),
    rand = random(space + tower),
    signs: Sign[] = [],
    shadows: Shadow[] = []
  const lobby = space === 'lobby-main',
    vip = space === 'office-vip',
    lounge = space === 'business-lounge',
    board = space === 'boardroom',
    bar = space === 'cafe-212',
    cafe = space === 'cafe-planb',
    retail = space === 'retail-unit'
  const endGlazed = bar || lounge || space === 'office-standard'
  const accent = tower === 'B' ? '#813e2e' : cafe ? '#a74829' : bar ? '#173b4b' : blue
  const wood = tower === 'B' || bar || board ? walnut : oak
  const box = b.box,
    add = b.add.bind(b)
  const reset = () => b.at(0, 0, 0)
  const shadow = (x: number, z: number, sx: number, sz: number, a = 0.57) =>
    shadows.push([x, z, sx, sz, a])
  const sign = (
    text: string,
    x: number,
    y: number,
    z: number,
    width: number,
    yaw = 0,
    kind: Sign['kind'] = 'name',
  ) => signs.push({ text, x, y, z, width, yaw, kind })
  const rod = (x: number, z: number, base: number, top: number, r = 0.016, c = brass) =>
    add('round', c, x, (base + top) / 2, z, r, top - base, r)
  function lamp(x: number, z: number, y: number, r = 0.15) {
    rod(x, z, h - 0.045, h, 0.115, ink)
    rod(x, z, y, h, 0.012, ink)
    rod(x, z, y + r * 0.63, y + r * 1.28, r * 0.68, brass)
    add('bulb', '#ffdb94', x, y, z, r * 2, r * 2, r * 2)
    rod(x, z, y - 0.99 * r, y - 0.92 * r, r * 0.69, brass)
  }
  function line(x: number, z: number, y: number, length: number) {
    for (const i of [-1, 1]) rod(x, z + i * length * 0.4, y, h, 0.012, ink)
    add('brass', brass, x, y, z, 0.071, 0.08, length)
    add('glow', '#ffe2ad', x, y - 0.044, z, 0.066, 0.012, length - 0.04)
  }
  function plant(x: number, z: number, s = 1) {
    b.at(x, 0, z, rand(), s)
    rod(0, 0, 0, 0.08, 0.41, ink)
    rod(0, 0, 0.07, 0.59, 0.52, sand)
    rod(0, 0, 0.48, 0.505, 0.531, brass)
    rod(0, 0, 0.59, 0.62, 0.48, walnut)
    for (let j = 0; j < 26; j++) {
      const a = j * 2.4,
        height = 0.34 + rand() * 1.26,
        spread = 0.16 + rand() * 0.37
      const r = spread * (1.3 - height * 0.48)
      const px = Math.sin(a) * r,
        pz = Math.cos(a) * r
      add('round', '#435137', px * 0.5, 0.57 + height * 0.5, pz * 0.5, 0.013, height + 0.06, 0.013, [
        Math.atan(pz / height),
        0,
        -Math.atan(px / height),
      ])
      add(
        'leaf',
        ['#406041', '#677944', '#455d31', '#234738'][j % 4],
        px * 1.2,
        0.6 + height,
        pz * 1.2,
        0.2 + rand() * 0.09,
        0.43 + rand() * 0.31,
        0.068,
        [Math.cos(a) * 1.18, a, -Math.sin(a) * 0.5],
      )
    }
    shadow(x, z, 0.67 * s, 0.66 * s)
    reset()
  }
  function sofa(x: number, z: number, angle: number, c = ivory, l = 2.25) {
    b.at(x, 0, z, angle)
    box(dark, 0, 0.18, 0, l - 0.15, 0.23, 0.71)
    add('brass', brass, 0, 0.25, 0, l - 0.08, 0.06, 0.82)
    add('soft', c, 0, 0.59, 0.34, l, 0.75, 0.23)
    for (let i = -1; i <= 1; i++) {
      add('soft', c, (i * (l - 0.31)) / 3, 0.39, -0.1, (l - 0.32) / 3, 0.226, 0.75)
      add('soft', c, (i * (l - 0.31)) / 3, 0.734, 0.18, (l - 0.32) / 3, 0.47, 0.217, [-0.14, 0, 0])
      if (i === 0) continue
      add('soft', c, i * (l / 2 - 0.084), 0.51, -0.01, 0.18, 0.53, 0.92)
      add('soft', i > 0 ? accent : '#c17c4b', i * (l / 2 - 0.4), 0.695, -0.018, 0.43, 0.435, 0.19, [
        -0.27,
        0.05,
        i * -0.19,
      ])
    }
    const sideways = Math.abs(Math.sin(angle)) > 0.8
    shadow(x, z, sideways ? 0.82 : l * 0.67, sideways ? l * 0.67 : 0.82)
    reset()
  }
  function chair(x: number, z: number, yaw: number, finish = accent, tall = false) {
    b.at(x, 0, z, yaw)
    const a = tall ? 0.78 : 0.45
    rod(0, 0, 0.02, 0.068, 0.48, dark)
    rod(0, 0, 0.055, 0.082, 0.46, brass)
    rod(0, 0, 0.065, a, 0.068, ink)
    rod(0, 0, 0.067, 0.088, 0.158, brass)
    if (tall) {
      box(brass, 0, 0.305, -0.19, 0.408, 0.026, 0.026)
      for (const side of [-1, 1]) box(brass, side * 0.19, 0.305, -0.08, 0.024, 0.026, 0.244)
      box(brass, 0, 0.305, 0.027, 0.408, 0.026, 0.026)
    }
    add('soft', finish, 0, a, 0, 0.55, 0.132, 0.52)
    add('soft', finish, 0, a + 0.25, 0.219, 0.554, 0.54, 0.106, [-0.13, 0, 0])
    for (const i of [-1, 1]) {
      add('brass', brass, i * 0.262, a + 0.1, 0.03, 0.024, 0.245, 0.032)
      add('soft', finish, i * 0.262, a + 0.218, 0.028, 0.057, 0.049, 0.35)
    }
    shadow(x, z, 0.49, 0.51, 0.48)
    reset()
  }
  const drink = (x: number, y: number, z: number) => {
    rod(x, z, y, y + 0.016, 0.169, ivory)
    rod(x, z, y + 0.015, y + 0.107, 0.108, ivory)
    rod(x, z, y + 0.107, y + 0.11, 0.083, walnut)
    for (const edge of [-1, 1]) box(white, x + 0.067, y + 0.062 + edge * 0.024, z, 0.039, 0.011, 0.013)
    box(white, x + 0.083, y + 0.062, z, 0.011, 0.053, 0.013)
    rod(x, z, y + 0.11, y + 0.111, 0.048, '#b67c49')
  }
  function table(x: number, z: number, wide = 0.86, top = 0.752) {
    rod(x, z, 0.02, 0.077, wide * 0.56, ink)
    rod(x, z, 0.07, top - 0.03, 0.106, brass)
    rod(x, z, top - 0.07, top - 0.03, wide, brass)
    rod(x, z, top - 0.03, top, wide, ivory)
    drink(x + 0.15, top, z + 0.05)
    shadow(x, z, wide * 0.9, wide * 0.85)
  }
  function books(x: number, y: number, z: number, n: number) {
    for (let i = 0; i < n; i++) {
      const size = 0.16 + rand() * 0.16
      box([sand, ivory, accent, ink, walnut][i % 5], x + i * 0.055, y + size * 0.5, z, 0.05, size, 0.17)
      box(gold, x + i * 0.055, y + 0.04, z + 0.087, 0.042, 0.006, 0.004)
      if (i % 2 === 0) box(sand, x + i * 0.055, y + size - 0.056, z + 0.087, 0.028, 0.028, 0.004)
    }
  }
  function shelves(x: number, z: number, cols: number, yaw = 0) {
    b.at(x, 0, z, yaw)
    for (let i = 0; i < cols; i++) {
      const xx = (i - (cols - 1) / 2) * 1.18
      add('timber', walnut, xx, 1.48, 0, 1.18, 2.94, 0.106)
      add('timber', wood, xx - 0.55, 1.48, 0.17, 0.068, 2.94, 0.45)
      add('timber', wood, xx, 0.406, 0.224, 1.1, 0.78, 0.31)
      for (let j = 0; j < 5; j++) {
        const y = 0.81 + j * 0.503
        add('timber', wood, xx, y, 0.213, 1.15, 0.034, 0.39)
        add('glow', '#ffc785', xx, y - 0.026, 0.323, 1.02, 0.018, 0.032)
        if (j === 4) continue
        if ((i + j) % 3 === 1) {
          add('leaf', sand, xx, y + 0.16, 0.24, 0.35, 0.32, 0.29)
          rod(xx, 0.24, y + 0.22, y + 0.36, 0.135, ivory)
        } else if ((i * 2 + j) % 5 === 0) {
          for (let k = 0; k < 4; k++)
            box(
              [accent, sand, walnut, ivory][k],
              xx - 0.18 + k * 0.013,
              y + 0.044 + k * 0.055,
              0.25,
              0.425,
              0.052,
              0.237,
              0.07 * k,
            )
          rod(xx + 0.23, 0.22, y + 0.017, y + 0.295, 0.174, brass)
        } else {
          books(xx - 0.43, y + 0.019, 0.21, 5 + Math.floor(rand() * 6))
          if (j % 2) rod(xx + 0.32, 0.211, y + 0.02, y + 0.24, 0.16, brass)
        }
      }
    }
    reset()
  }
  function monitor(x: number, z: number, yaw = 0) {
    b.at(x, 0, z, yaw)
    box(ink, 0, 0.82, 0, 0.25, 0.019, 0.16)
    box(ink, 0, 0.948, 0, 0.044, 0.28, 0.033)
    box('#151d21', 0, 1.126, 0, 0.69, 0.41, 0.047)
    box('#395468', 0, 1.126, 0.025, 0.654, 0.37, 0.009)
    box('#b3aea5', 0, 0.821, 0.3, 0.41, 0.025, 0.15)
    reset()
  }

  // Slab, reveals and the recessed ceiling
  box('#c6b39e', 0, h + 0.077, 0, w * 2 + 0.1, 0.15, d * 2 + 0.1)
  box('#9e7853', 0, h - 0.009, 0, w * 2 - 0.44, 0.019, d * 2 - 0.5)
  box(ivory, 0, h - 0.065, 0, w * 2 - 0.71, 0.1, d * 2 - 0.83)
  for (const i of [-1, 1]) {
    add('glow', '#ffd483', i * (w - 0.304), h - 0.061, 0, 0.074, 0.097, 2 * d - 0.51)
    add('glow', '#ffd483', 0, h - 0.071, i * (d - 0.34), w * 2 - 0.5, 0.056, 0.066)
    box('#433327', i * (w - 0.76), h - 0.14, 0, 0.11, 0.083, 2 * d - 1.35)
    for (let z = 1 - d; z < d; z += 1.55) {
      add('glow', white, i * (w - 0.76), h - 0.184, z, 0.078, 0.016, 0.34)
    }
  }
  const slats = cafe || bar || lounge
  if (slats)
    for (let i = -13; i <= 13; i++) {
      add('timber', wood, i * 0.16, h - 0.18, 0, 0.072, 0.14, 2 * d - 1)
      if (i % 5 === 0) add('glow', '#ffcb78', i * 0.16, h - 0.25, 0, 0.03, 0.014, 2 * d - 1)
    }
  // Glazed facade, brushed aluminium mullions and sill
  function windows(x: number, z: number, span: number, yaw: number) {
    b.at(x, 0, z, yaw)
    const count = Math.round(span / 1.84)
    for (let i = 0; i <= count; i++) {
      const xx = span * (i / count - 0.5)
      box(ink, xx, h / 2, 0, 0.092, h, 0.166)
      add('brass', brass, xx, h / 2, 0.087, 0.034, h, 0.024)
    }
    for (const y of [0.13, h - 0.14, h * 0.78]) {
      box(ink, 0, y, 0, span, 0.07, 0.093)
    }
    add('marble', ivory, 0, 0.085, 0.013, span, 0.167, 0.301)
    reset()
  }
  windows(w, 0, d * 2, -Math.PI / 2)
  if (endGlazed) windows(0, -d, 2 * w, 0)
  else {
    box(walnut, 0, h / 2, -d - 0.058, 2 * w, h, 0.12)
    for (let i = 0; i < 2 * w; i += 0.124) add('timber', wood, i - w, h / 2, -d + 0.044, 0.077, h, 0.144)
  }
  box(walnut, -w - 0.065, h / 2, 0, 0.13, h, 2 * d)
  for (let i = 0.6 - d; i < d + 0.49; i += 1.2) {
    add('timber', wood, -w + 0.035, h / 2, i, 0.07, h - 0.01, 1.184)
    add('brass', brass, -w + 0.075, h / 2, i + 0.591, 0.025, h, 0.011)
  }
  for (const y of [0.115, h - 0.2]) add('glow', '#ffcf86', -w + 0.083, y, 0, 0.036, 0.032, d * 2)
  for (let i = 1 - d; i < d; i += 4) {
    add('marble', ivory, -w + 0.158, h * 0.5, i, 0.255, h, 0.338)
    add('brass', brass, -w + 0.29, h * 0.5, i, 0.019, h, 0.032)
  }
  if (lobby) {
    // Full-height bookmatched stone at the reception end, fluted desk and brass halo lights
    for (let i = -2; i <= 2; i++) {
      add(
        'marble',
        tower === 'A' ? '#2d4447' : '#663929',
        i * 1.059,
        h * 0.5,
        -d + 0.172,
        1.048,
        h,
        0.213,
      )
      add('brass', brass, i * 1.059 + 0.527, h * 0.5, -d + 0.286, 0.011, h, 0.018)
    }
    for (const i of [-1, 1]) {
      add('glow', '#ffce85', i * 2.68, h * 0.5, -d + 0.155, 0.035, h, 0.02)
      plant(i * 3.06, -d + 1.7, 1.3)
    }
    sign('L U S A I L', 0, 2.68, -d + 0.305, 4.42)
    add('marble', ivory, 0, 0.56, -d + 2.43, 4.59, 1.065, 1.053)
    add('brass', gold, 0, 0.075, -d + 2.48, 4.65, 0.14, 1.1)
    for (let i = -35; i <= 35; i++) add('timber', wood, i * 0.046, 0.566, -d + 2.976, 0.03, 0.82, 0.047)
    add('glow', '#ffcc80', 0, 0.991, -d + 3, 3.27, 0.023, 0.023)
    for (const i of [-1, 1]) box(ink, i * 1.3, 1.139, -d + 2.17, 0.66, 0.326, 0.062)
    shadow(0, -d + 2.63, 3.3, 1.34, 0.83)
    for (const z of [-3.56, 1.28, 6.12]) {
      for (let i = 0; i < 3; i++) {
        const radius = 1.18 - i * 0.31
        const y = 3.84 - 0.34 * i
        for (let j = 0; j < 48; j++) {
          const a = (j * Math.PI) / 24,
            x = Math.sin(a) * radius,
            p = z + Math.cos(a) * radius
          add('brass', gold, x, y, p, radius * 0.136, 0.086, 0.082, a)
          add('glow', '#ffd9a7', x, y - 0.048, p, radius * 0.135, 0.021, 0.07, a)
          if (j % 16 === 0) rod(x, p, y, h, 0.009, brass)
        }
      }
    }
    for (const z of [-2.84, 1.08, 5.22]) {
      sofa(-3.1, z, -Math.PI / 2, ivory, 2.55)
      table(-2.02, z, 0.71, 0.43)
      sign('MARINA', -w + 0.103, 2.25, z, 2.96, Math.PI / 2, 'print')
    }
    for (const z of [-5.12, -0.97, 3.14, 7.27]) plant(-3.18, z, 1.14)
    for (const z of [-4.44, 1.8, 8.04]) {
      add('marble', ivory, 3.41, h * 0.5, z, 0.64, h, 0.7)
      add('brass', gold, 3.41, 0.22, z, 0.68, 0.44, 0.74)
      add('glow', '#ffca66', 3.07, h * 0.5, z, 0.046, h, 0.043)
      shadow(3.41, z, 0.6, 0.91)
    }
    for (const z of [-1.89, 4.05]) {
      sofa(2.81, z, Math.PI / 2, accent)
      table(1.8, z, 0.68, 0.48)
    }
  } else if (vip) {
    shelves(0, -d + 0.17, 4)
    for (const i of [-1, 1]) {
      add('timber', wood, i * 1.3, 0.39, -5.32, 0.144, 0.78, 1.056)
      chair(i * 0.83, -4.08, 0, '#a27553')
    }
    add('timber', walnut, 0, 0.758, -5.32, 3.18, 0.104, 1.077)
    add('brass', brass, 0, 0.687, -5.32, 3.19, 0.038, 1.071)
    add('timber', wood, 0, 0.483, -4.937, 2.55, 0.41, 0.048)
    shadow(0, -5.32, 2.39, 1.33)
    chair(0, -6.45, Math.PI, ink)
    monitor(-0.53, -5.21, Math.PI)
    drink(0.84, 0.818, -5)
    box('#302626', 0.34, 0.814, -5.31, 0.76, 0.008, 0.41)
    box(sand, 0.49, 0.827, -5.27, 0.227, 0.018, 0.298, -0.09)
    box('#fcf2dc', 0.49, 0.838, -5.27, 0.209, 0.007, 0.28, -0.09)
    add('brass', gold, 0.295, 0.828, -5.254, 0.011, 0.011, 0.158, -0.22)
    line(0, -5.29, 2.53, 2.38)
    plant(2.02, -6.72)
    sign('LUSAIL', -w + 0.1, 1.76, -3.8, 2.27, Math.PI / 2, 'print')
    sofa(1.937, 0.993, Math.PI / 2, accent, 2.74)
    table(0.79, 0.89, 0.8, 0.46)
    plant(2.08, 2.906)
    lamp(1.64, 1.84, 2.03, 0.236)
  } else if (board) {
    for (let i = 0; i < 3; i++) {
      add('timber', walnut, 0, 0.759, (i - 1) * 2.125, 1.54, 0.104, 2.11)
    }
    box(ink, 0, 0.82, 0, 0.16, 0.022, 5.96)
    for (const i of [-1, 1]) {
      box(ink, 0, 0.381, i * 2.23, 1.296, 0.754, 0.139)
      chair(0, 3.559 * i, i === 1 ? 0 : Math.PI, ink)
      for (let j = -3; j <= 3; j++) {
        const z = j * 0.855
        chair(i * 1.14, z, (i * Math.PI) / 2, '#3b393a')
        box(ivory, i * 0.493, 0.825, z, 0.35, 0.014, 0.255)
        box(ink, i * 0.486, 0.838, z - 0.073, 0.15, 0.014, 0.016)
        drink(i * 0.43, 0.813, z + 0.232)
      }
      line(i * 0.43, 0, 2.646, 6.23)
    }
    shadow(0, 0, 1.93, 4.98, 0.79)
    box(ink, 0, 1.65, -d + 0.158, 3.313, 1.733, 0.178)
    sign('L U S A I L', 0, 1.65, -d + 0.26, 3.186, 0, 'screen')
    plant(2.98, -4.87)
    plant(-2.98, -4.87)
    sign('MARINA', -w + 0.1, 1.736, 0.16, 3.8, Math.PI / 2, 'print')
  } else if (lounge) {
    shelves(-w + 0.107, -2.8, 4, Math.PI / 2)
    for (const z of [1.7, -4.12]) {
      sofa(1.678, z - 1.37, Math.PI, accent, 2.796)
      sofa(1.678, z + 1.37, 0, '#c48b5b', 2.796)
      table(1.31, z, 1.146, 0.4)
      table(2.1, z + 0.17, 0.66, 0.498)
      for (let j = 0; j < 3; j++)
        lamp(1.75 + j * 0.35, z + (j % 2) * 0.326, 2.485 - 0.31 * j, 0.22 - j * 0.023)
    }
    plant(3.192, -1.39)
    plant(-2.873, -6.28, 1.26)
    plant(3.306, 4.166, 1.13)
  } else if (cafe) {
    shelves(-3.91, -2.661, 10, Math.PI / 2)
    box(accent, -2.09, 0.533, -2.66, 0.905, 1.053, 11.793)
    for (let i = 0; i < 198; i++)
      add('timber', oak, -1.621, 0.528, -8.543 + i * 0.059, 0.076, 0.99, 0.034)
    add('marble', ivory, -2.053, 1.052, -2.66, 1.149, 0.12, 11.946)
    add('glow', '#ffcf91', -1.561, 0.967, -2.66, 0.055, 0.042, 11.796)
    shadow(-2.05, -2.66, 1, 8, 0.87)
    for (let i = 0; i < 8; i++) {
      const z = 2.69 - i * 1.52
      lamp(-1.994, z, 2.171, 0.179)
      if (i % 3 === 0) {
        box(ink, -2.09, 1.369, z, 0.431, 0.541, 0.648)
        add('brass', brass, -1.86, 1.503, z, 0.096, 0.178, 0.613)
        box('#343235', -1.823, 1.158, z, 0.17, 0.05, 0.617)
        for (const side of [-1, 1]) {
          const head = z + side * 0.148
          rod(-1.815, head, 1.364, 1.42, 0.093, brass)
          box(ink, -1.715, 1.376, head, 0.175, 0.035, 0.035)
          drink(-1.82, 1.184, head)
          for (let k = 0; k < 3; k++)
            rod(-2.081, head, 1.642 + k * 0.048, 1.714 + k * 0.048, 0.115, ivory)
        }
      } else drink(-1.759, 1.117, z)
    }
    for (let i = 0; i < 7; i++) {
      const z = 7.026 - i * 3.062
      table(2.49, z)
      chair(2.49, z + 0.697, 0, sand)
      chair(2.49, z - 0.697, Math.PI, accent)
    }
    add('marble', accent, 0, 1.9, -d + 0.154, 4.1, 2.06, 0.065)
    sign('P L A N   B', 0, 1.904, -d + 0.202, 4)
    plant(-2.24, 4.41, 1.279)
    plant(3.18, -0.779)
  } else if (bar) {
    for (let i = 0; i < 6; i++) {
      const z = 10.6 - i * 4.39
      add('timber', walnut, 3.06, 1.065, z, 0.818, 0.121, 4.354)
      box(ink, 3, 0.51, z + 1.61, 0.51, 1.013, 0.087)
      drink(3.11, 1.126, z + 0.44)
      drink(3.11, 1.126, z - 1.62)
      for (const i of [-1, 1]) {
        chair(2.14, z + i * 1.1, -Math.PI / 2, '#bb7a51', true)
        lamp(3.06, z + i * 1.1, 2.521, 0.102)
      }
      sofa(-3.26, z, -Math.PI / 2, accent, 2.972)
      table(-2.228, z, 0.68, 0.55)
      plant(-3.06, z - 2.02)
    }
    sign('2 1 2', -3.864, 1.94, -2.446, 2.447, Math.PI / 2)
  } else if (retail) {
    shelves(-w + 0.108, -0.026, 8, Math.PI / 2)
    for (const z of [2.41, 0.321, -1.71]) {
      add('marble', ivory, -0.811, 0.477, z, 2.503, 0.946, 1.235)
      shadow(-0.811, z, 2.1, 1.095)
      for (let i = 0; i < 4; i++) {
        const x = -1.703 + i * 0.59
        for (let j = 0; j <= i; j++)
          box(
            [walnut, accent, sand, blue][j],
            x,
            0.992 + 0.053 * j,
            z,
            0.408,
            0.047,
            0.581,
            (rand() - 0.5) * 0.333,
          )
      }
      lamp(-0.82, z, 2.44)
    }
    plant(2.54, -4.552)
    sign('B O O K S', 0, 1.91, -d + 0.18, 3.3)
  } else {
    for (const i of [-1, 1]) {
      for (let j = -1; j <= 1; j++) {
        const z = j * 4.1
        add('timber', oak, 2.18 * i, 0.766, z, 2.451, 0.089, 1.466)
        shadow(2.18 * i, z, 1.93, 1.53)
        line(2.18 * i, z, 2.583, 2.747)
        for (const k of [-1, 1]) {
          box(ink, 2.18 * i + 1.03 * k, 0.38, z, 0.081, 0.75, 1.338)
          monitor(2.18 * i - 0.39, z + 0.2 * k, k === 1 ? 0 : Math.PI)
          chair(2.18 * i - 0.39, z + k * 1.12, k === 1 ? 0 : Math.PI)
        }
        drink(i * 2.78, 0.81, z + 0.498)
      }
      plant(i * 2.82, -7.066)
    }
  }
  return { batch: b, dimensions, signs, shadows }
}
