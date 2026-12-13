import { Batch } from '../Batch'
import { furniture } from '@/lib/building'

const oak = '#bb8555',
  stone = '#efe6d8',
  black = '#243040',
  brass = '#ac8050',
  teal = '#396267',
  cloth = '#a9b8b4'
export function furnish(b: Batch, id: string) {
  const [w, d] = furniture.items[id].footprint
  const box = b.box
  const round = (
    c: string,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth = width,
  ) => b.add('round', c, x, y, z, width, height, depth)
  const chair = (x: number, z: number, a = 0, c = teal) => {
    round(black, x, 0.08, z, 0.38, 0.047)
    round(black, x, 0.25, z, 0.065, 0.36)
    box(c, x, 0.47, z, 0.5, 0.125, 0.49, a)
    box(c, x + Math.sin(a) * 0.225, 0.696, z + Math.cos(a) * 0.225, 0.5, 0.44, 0.09, a)
  }
  const table = (x: number, z: number, width: number, depth: number, c = oak, h = 0.76) => {
    box(c, x, h, z, width, 0.081, depth)
    for (const i of [-1, 1]) box(black, x + width * 0.39 * i, h / 2, z, 0.055, h, depth * 0.81)
  }
  const monitor = (x: number, z: number) => {
    box(black, x, 0.958, z, 0.055, 0.35, 0.05)
    box(black, x, 1.14, z, 0.64, 0.38, 0.054)
    box('#5c91a6', x, 1.14, z + 0.03, 0.58, 0.33, 0.013)
    box('#d0ccbc', x, 0.824, z + 0.28, 0.39, 0.022, 0.15)
  }
  const sofa = (z: number, a = 0) => {
    const sign = a ? -1 : 1
    box(black, 0, 0.2, z, 2, 0.23, 0.71)
    box(cloth, 0, 0.58, z + 0.34 * sign, 2.05, 0.68, 0.19)
    for (const i of [-1, 1]) {
      box(cloth, i * 0.965, 0.458, z, 0.175, 0.49, 0.84)
      box('#d9d7ca', i * 0.44, 0.41, z, 0.85, 0.21, 0.65)
      box(i > 0 ? teal : brass, i * 0.65, 0.657, z + 0.14 * sign, 0.34, 0.34, 0.18, [0, 0, i * 0.13])
    }
  }
  b.add('shade', '#1c202b', 0, 0.009, 0, w * 0.98, 0.012, d * 0.91)
  switch (id) {
    case 'plant':
      b.add('cone', stone, 0, 0.29, 0, 0.29, 0.56, 0.29, [Math.PI, 0, 0])
      round(brass, 0, 0.54, 0, 0.43, 0.1)
      for (let j = 0; j < 12; j++) {
        const n = j * 2.4
        b.add(
          'cone',
          ['#2f6653', '#719357', '#1e5141'][j % 3],
          Math.sin(n) * 0.139,
          0.84 + (j % 4) * 0.09,
          Math.cos(n) * 0.139,
          0.21,
          0.9,
          0.16,
          [0.22 + (j % 4) * 0.119, n, 0],
        )
      }
      break
    case 'desk':
    case 'executive':
    case 'bench':
    case 'class':
      table(
        0,
        id === 'bench' ? 0 : -0.27,
        w * 0.96,
        id === 'bench' ? 1.24 : d * 0.49,
        id === 'executive' ? oak : stone,
      )
      chair(0, id === 'bench' ? 0.92 : 0.412, 0, id === 'executive' ? black : teal)
      if (id !== 'class') monitor(0, id === 'bench' ? 0.12 : -0.42)
      if (id === 'bench') chair(0, -0.92, Math.PI)
      if (id !== 'class') {
        box('#f8f5ea', 0.5, 0.819, -0.25, 0.23, 0.017, 0.31)
        box(black, -0.54, 0.49, -0.27, 0.31, 0.59, 0.49)
      }
      break
    case 'board':
    case 'conference':
    case 'boardroom': {
      const n = id === 'board' ? 3 : id === 'conference' ? 5 : 7
      table(0, 0, w - 1.23, d - 1.22, id === 'boardroom' ? '#9f623e' : oak)
      box(black, 0, 0.805, 0, w - 1.57, 0.019, 0.12)
      for (const side of [-1, 1]) {
        if (n > 3) chair(side * (w * 0.5 - 0.29), 0, (side * Math.PI) / 2, black)
        for (let i = 0; i < n; i++) {
          const x = ((i - (n - 1) / 2) * (w - 1.29)) / n
          chair(x, side * (d / 2 - 0.32), side > 0 ? 0 : Math.PI, black)
          if (n > 3) box(stone, x, 0.811, side * 0.42, 0.31, 0.017, 0.24)
        }
      }
      break
    }
    case 'sofa':
      sofa(0)
      break
    case 'lounge':
      box('#817d76', 0, 0.021, 0, 2.89, 0.025, 2.38)
      sofa(0.8)
      sofa(-0.8, Math.PI)
      round(brass, 0, 0.23, 0, 0.35, 0.4)
      round(stone, 0, 0.47, 0, 0.65, 0.07)
      break
    case 'cafe':
      round(brass, 0, 0.4, 0, 0.14, 0.75)
      round(stone, 0, 0.77, 0, 0.94, 0.09)
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3
        chair(Math.sin(a) * 0.79, Math.cos(a) * 0.79, a, i === 0 ? teal : '#ab7856')
        round('#fcf3e0', Math.sin(a) * 0.26, 0.86, Math.cos(a) * 0.26, 0.11, 0.1)
      }
      round(oak, 0, 2.45, 0, 0.41, 0.23)
      b.add('glow', '#ffcc74', 0, 2.32, 0, 0.21, 0.04, 0.21)
      break
    case 'chair':
      chair(0, 0)
      break
    case 'stool':
      table(0, -0.32, 1, 0.56, oak, 1.07)
      round(black, 0, 0.39, 0.33, 0.11, 0.76)
      round(teal, 0, 0.78, 0.33, 0.49, 0.11)
      break
    case 'screen':
    case 'whiteboard':
    case 'mirror':
    case 'curtain':
      box(black, 0, 1.32, 0, w, 1.2, 0.08)
      box(id === 'screen' ? '#3d6477' : stone, 0, 1.32, 0.05, w - 0.1, 1.09, 0.04)
      for (const x of [-0.32, 0.32]) box(black, x, 0.45, 0, 0.04, 0.89, 0.06)
      break
    case 'lift':
      box('#566375', 0, 1.1, 0, w, 2.2, d)
      for (const sign of [-1, 1]) box('#bdab90', sign * 0.451, 1.04, d / 2, 0.87, 2.05, 0.08)
      b.add('glow', '#87f2c9', 0, 2.13, d / 2, 0.25, 0.09, 0.09)
      break
    case 'stairs':
      for (let i = 0; i < 11; i++)
        box(i % 2 ? cloth : stone, 0, 0.123 * i, 1.5 - i * 0.3, 2.05, 0.16, 0.32)
      box(black, 1.03, 1.53, 0, 0.055, 0.05, 3.54, [0.393, 0, 0])
      break
    case 'booth':
      box(teal, 0, 1.1, -0.54, 1.19, 2.26, 0.1)
      box(teal, 0, 2.28, 0, 1.2, 0.08, 1.2)
      for (const i of [-1, 1]) b.add('glass', '#91c8d7', i * 0.53, 1.11, 0, 0.1, 2.22, 1.15)
      chair(0, 0.23)
      break
    case 'wc':
    case 'sink':
      box(stone, 0, 0.4, -d * 0.26, w, 0.84, d * 0.43)
      round('#ffffff', 0, id === 'sink' ? 0.84 : 0.44, 0.12, w * 0.51, 0.14, d * 0.53)
      round('#78929f', 0, id === 'sink' ? 0.915 : 0.52, 0.12, w * 0.32, 0.019, d * 0.36)
      break
    case 'bed':
      box(black, 0, 0.32, 0, 0.6, 0.62, 1.8)
      box('#f2eee6', 0, 0.68, 0, 1, 0.21, 2)
      box(cloth, 0, 0.84, -0.67, 0.82, 0.16, 0.43)
      break
    case 'shelf':
    case 'lockers':
    case 'server':
    case 'fridge':
    case 'pedestal': {
      const h = furniture.items[id].height
      box(id === 'server' ? black : id === 'shelf' ? oak : stone, 0, h / 2, 0, w, h, d)
      for (let i = 1; i < 7; i++)
        box(id === 'server' ? teal : brass, 0, (i * h) / 7, d / 2, w - 0.04, 0.04, 0.034)
      break
    }
    case 'canopy':
      for (const x of [-2, 2]) for (const z of [-1.6, 1.6]) round(brass, x, 1.3, z, 0.18, 2.6)
      b.add('glass', '#8ad1e9', 0, 2.6, 0, w, 0.14, d)
      break
    case 'bay':
    case 'mat':
    case 'stage':
      box(
        id === 'stage' ? oak : teal,
        0,
        id === 'stage' ? 0.21 : 0.02,
        0,
        w - 0.12,
        id === 'stage' ? 0.41 : 0.02,
        d - 0.12,
      )
      box(stone, 0, 0.041, 0, w - 0.18, 0.01, 0.09)
      break
    case 'gates':
      for (const x of [-0.9, 0, 0.9]) box(black, x, 0.52, 0, 0.19, 1, 0.8)
      break
    case 'pendant':
      b.add('glow', stone, 0, 2.4, 0, 0.33, 0.33, 0.33)
      break
    case 'coffee':
    case 'reception':
    case 'pastry':
      box(oak, 0, 0.5, 0, w, 1, d)
      for (let i = 0; i < w; i += 0.121) box(brass, i - w / 2, 0.49, d * 0.5, 0.035, 0.96, 0.025)
      box(stone, 0, 1.04, 0, w + 0.06, 0.11, d + 0.08)
      b.add('glow', '#f7c16f', 0, 0.96, d * 0.5, w, 0.046, 0.08)
      if (id === 'coffee') {
        box(black, -0.42, 1.34, 0, 0.9, 0.56, 0.51)
        for (let i = 0; i < 4; i++) round(stone, 0.3 + 0.23 * i, 1.24, 0, 0.16, 0.28)
      }
      if (id === 'pastry') b.add('glass', '#9ee6f9', 0, 1.41, 0, w, 0.68, d)
      break
  }
}
