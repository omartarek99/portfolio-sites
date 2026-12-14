import { Vector3, MathUtils } from 'three'
import type { Space } from '@/lib/schemas'

// Local metres, with the window wall on the positive X side of the room.
// Both the eye and its subject have a quadratic rail to keep turns gradual.
type Point = [number, number, number]
type Rail = [Point, Point, Point]
const paths: Record<Space, { eye: Rail; look: Rail }> = {
  'lobby-main': {
    eye: [
      [0.79, 1.68, 6.62],
      [-0.88, 1.59, 2.34],
      [-0.45, 1.59, -3.2],
    ],
    look: [
      [-0.6, 1.6, -5.5],
      [0.5, 1.42, -5.9],
      [0.1, 1.89, -9],
    ],
  },
  'office-vip': {
    eye: [
      [-1.86, 1.58, 3.6],
      [-1.93, 1.6, 0.5],
      [1.66, 1.49, -2.9],
    ],
    look: [
      [0.94, 1.15, -1.8],
      [0.12, 1.18, -4.4],
      [-0.3, 1.15, -5.8],
    ],
  },
  'business-lounge': {
    eye: [
      [-2.94, 1.5, 4.8],
      [-2.26, 1.58, -1.44],
      [-0.45, 1.49, -2.15],
    ],
    look: [
      [0.52, 1, -0.24],
      [2.93, 1, -2.1],
      [3.75, 1.02, -4.71],
    ],
  },
  boardroom: {
    eye: [
      [-0.66, 1.61, 5.29],
      [3.72, 1.67, 4.57],
      [2.67, 1.5, -0.99],
    ],
    look: [
      [0, 1.19, -2.81],
      [-0.65, 1, -0.2],
      [-0.67, 1.1, -2.19],
    ],
  },
  'cafe-planb': {
    eye: [
      [2.34, 1.6, 8.78],
      [-0.61, 1.64, 4.04],
      [0.19, 1.55, -1.43],
    ],
    look: [
      [-2, 0.98, 1.34],
      [-2.85, 1.41, 0.08],
      [-2.4, 1.31, -6.18],
    ],
  },
  'cafe-212': {
    eye: [
      [-1.48, 1.58, 10.12],
      [-1.69, 1.6, 1.38],
      [1.18, 1.59, -4.18],
    ],
    look: [
      [1.64, 1.12, -0.57],
      [3.88, 1.17, -3.73],
      [6, 1.27, -6.89],
    ],
  },
  'retail-unit': {
    eye: [
      [1.74, 1.61, 5.29],
      [2.61, 1.55, 2.34],
      [1.5, 1.55, -2.23],
    ],
    look: [
      [-0.8, 1.12, -1.2],
      [-2.16, 1.2, -0.54],
      [-1.4, 1.18, -4.5],
    ],
  },
  'office-standard': {
    eye: [
      [0.57, 1.68, 6.65],
      [-0.16, 1.56, 1.49],
      [-0.23, 1.54, -2.72],
    ],
    look: [
      [-1.5, 1.12, 0.94],
      [2.45, 1.02, -2.48],
      [1.22, 1.14, -6.42],
    ],
  },
}

function point(rail: Rail, t: number, out: Vector3) {
  const [a, b, c] = rail,
    k = 1 - t
  const coord = (i: number) => k * k * a[i] + 2 * k * t * b[i] + t * t * c[i]
  return out.set(coord(0), coord(1), coord(2))
}
export function walkPath(space: Space, t: number, eye: Vector3, look: Vector3) {
  const path = paths[space],
    progress = MathUtils.clamp(t, 0, 1)
  point(path.eye, progress, eye)
  point(path.look, progress, look)
}
