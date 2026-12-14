import { Vector3, MathUtils } from 'three'
import { visits, enterAt, leaveAt, type Pose } from '@/lib/visits'
import type { Tower } from '@/lib/schemas'
import { walkPath } from './paths'

// One camera, in world metres, from the boulevard through every doorway.
// Progress is expressed in rooms. Whole numbers after 0 are the midpoints
// of the lifts between floors, where both openings can be seen together.
type Key = { at: number; pose: Pose }
export const insideAt = (i: number) => (i === 0 ? 0.415 : 0.335)
export const walkEnd = 0.635
export const titleAt = 0.036

export function flight(
  tower: Tower,
  width: number,
  height: number,
  rtl = false,
  departure: Pose | null = null,
) {
  const rooms = visits[tower],
    aspect = width / height,
    compact = width <= 760 || aspect <= 0.9
  const keys: Key[] = []
  const key = (at: number, ...pose: Pose) => keys.push({ at, pose })
  const roomFov = MathUtils.clamp(MathUtils.radToDeg(2 * Math.atan(0.89 / aspect)), 49, 83)
  // Use the long axis of the boulevard as a telephoto sightline. Anchor
  // the top of the red crown while the field of view widens on portrait screens.
  const halfView = Math.max(0.08, 0.097 / aspect)
  const titleView = compact ? Math.max(0.181, 0.14 / aspect) : Math.max(0.15, 0.215 / aspect)
  const lens = (half: number) => MathUtils.radToDeg(2 * Math.atan(half))
  const dx = compact ? 0 : (rtl ? 1 : -1) * 0.193
  const dy = 0.36 - 0.147 / (2 * titleView)
  const first = rooms[0]
  const x = first.x
  if (departure) {
    key(0, ...departure)
    // Round the near side of the towers even when the orbit starts at the back.
    const yaw = Math.atan2(departure[0], departure[2])
    const radius = Math.max(143, Math.hypot(departure[0], departure[2]) * 0.76)
    const high = Math.max(48, departure[1])
    for (const u of [0.25, 0.5, 0.75]) {
      const a = yaw * (1 - u),
        r = MathUtils.lerp(radius, 132, u)
      key(
        0.126 * u,
        r * Math.sin(a),
        MathUtils.lerp(high, 14, u),
        r * Math.cos(a),
        x * u,
        MathUtils.lerp(72, 17, u),
        10 * u,
        MathUtils.lerp(departure[6], compact ? 55 : 39, u),
        departure[7] * (1 - u),
        departure[8] * (1 - u),
      )
    }
    key(0.126, x - 27, 27, 126, x - 1.5, 26, 15, compact ? 64 : 50, dx * 0.19, compact ? 0.027 : -0.014)
  } else {
    key(0, 378, 1.62, 354, 4, 112, 3, lens(halfView), 0, 0.385 - 0.091 / (2 * halfView))
    key(titleAt, 286, 1.62, 269, 1, 100, 4, lens(titleView), dx, dy)
    // Tilt down early enough to follow the traffic. Float just above the
    // centre line, then crane over the crossing as the lobby comes into view.
    const west = tower === 'A'
    key(0.066, 194, 1.89, 184, 1, 59, 5, lens(Math.max(0.37, 0.25 / aspect)), dx * 0.5, dy * 0.2)
    key(0.089, 129, 2.15, 125.4, 9, 34, 12, compact ? 71 : 54, dx * 0.19, -0.018)
    key(0.113, 97, 2.38, 95.8, 12 + x * 0.38, 18, 15, compact ? 70 : 55, dx * 0.09, 0)
    key(0.137, 72, 2.94, 73, 7 + x * 0.72, 10, 17, compact ? 68 : 54, 0, 0)
    key(
      0.159,
      west ? 39 : 53,
      4.15,
      west ? 58 : 61,
      west ? x + 17 : x + 5,
      6.8,
      19,
      compact ? 65 : 52,
      0,
      0,
    )
    key(
      0.18,
      west ? 4 : 40,
      west ? 5.42 : 4.58,
      54.7,
      west ? x + 11 : x + 2,
      4.6,
      20,
      compact ? 63 : 49,
      0,
      0,
    )
  }
  key(0.202, x + 3.6, 4.24, 50.5, x, 3.35, 21, compact ? 62 : 46, 0, 0)
  key(0.243, x - 0.68, 2.65, 33.6, x, 2.44, 19, compact ? 68 : 46, 0, 0)
  const eye = new Vector3(),
    target = new Vector3()
  rooms.forEach((r, i) => {
    const last = i === rooms.length - 1
    const at = insideAt(i),
      end = last ? 1 : walkEnd
    const { x, y, front, center } = r
    const enter = (t: number, progress: number) => {
      walkPath(r.space, progress, eye, target)
      key(
        i + t,
        x + eye.x,
        y + eye.y,
        center + eye.z,
        x + target.x,
        y + target.y,
        center + target.z,
        roomFov,
        0,
        0,
      )
    }
    const door = enterAt(i)
    // Let the eye level out and the lens settle before crossing the glass.
    // Use the same side of the facade for both halves of each rising arc.
    const side = i % 2 ? 1 : -1
    if (i > 0) {
      key(
        i + 0.084,
        x + side * 2.8,
        y + 1.95,
        front + 10.2,
        x,
        y + 1.69,
        front - 3,
        compact ? 72 : 48,
        0,
        0,
      )
    }
    key(
      i + door - (i ? 0.064 : 0.031),
      x + side * 0.38,
      y + 1.73,
      front + 2.05,
      x,
      y + 1.61,
      center - 1,
      roomFov - 1,
      0,
      0,
    )
    key(i + door, x, y + 1.67, front, x, y + 1.61, center - 1, roomFov, 0, 0)
    // A short, straight dolly through the threshold before the lateral
    // pan. Shallow rooms such as the boardroom need less forward travel.
    walkPath(r.space, 0, eye, target)
    const step = Math.min(0.61, (r.d - eye.z) * 0.42)
    key(
      i + door + 0.041,
      x + eye.x * 0.1,
      y + 1.64,
      front - step,
      x + target.x * 0.13,
      y + 1.57,
      center - 1,
      roomFov,
      0,
      0,
    )
    for (let j = 0; j <= 12; j++) {
      const u = j / 12
      // Match the incoming pace, then ease to a stop at the far end.
      enter(at + (end - at) * u, u + u * u * (1 - u))
    }
    if (last) return
    // Back out on the same clear aisle, looking into the room. Then swing
    // away from the wall before ascending and meeting the following window.
    for (let j = 1; j <= 10; j++) {
      const u = j / 10
      enter(end + 0.124 * u, 1 - u * u * (2 - u))
    }
    key(i + leaveAt, x + 0.22, y + 1.68, front, x, y + 1.58, center - 0.8, roomFov, 0, 0)
    const next = rooms[i + 1],
      lift = next.y - y
    key(
      i + 0.915,
      x - side * 2.8,
      y + 2.35,
      front + 10.2,
      x,
      y + 1.92,
      front - 3,
      compact ? 72 : 48,
      0,
      0,
    )
    const mid = (x + next.x) * 0.5,
      orbit = i % 2 === 0 ? 1 : -1
    key(
      i + 1,
      mid + orbit * (5 + lift * 0.095),
      y + lift * 0.5 + 1.85,
      Math.max(front, next.front) + 15.5 + lift * 0.37,
      mid,
      y + lift * 0.5 + 1.7,
      (front + next.front) * 0.5,
      compact ? 70 : 53,
      0,
      0,
    )
  })
  // Shape-preserving cubic Hermite tangents avoid overshooting the floor,
  // crossing a lintel or drifting through walls at a change of direction.
  const slopes = keys.map(({ at, pose }, i) =>
    pose.map((value, j) => {
      const before = keys[i - 1],
        after = keys[i + 1]
      const left = before && (value - before.pose[j]) / (at - before.at)
      const right = after && (after.pose[j] - value) / (after.at - at)
      if (!before) return right
      if (!after) return 0
      return left * right > 0 ? (2 * left * right) / (left + right) : 0
    }),
  )
  const result = new Array<number>(9) as Pose
  return (progress: number): Pose => {
    const t = MathUtils.clamp(progress, 0, rooms.length)
    let i = 0
    while (i < keys.length - 2 && t > keys[i + 1].at) i++
    const a = keys[i],
      b = keys[i + 1],
      dt = b.at - a.at,
      u = (t - a.at) / dt,
      v = 1 - u
    for (let j = 0; j < result.length; j++) {
      result[j] =
        (1 + 2 * u) * v * v * a.pose[j] +
        (1 + 2 * v) * u * u * b.pose[j] +
        dt * u * v * (v * slopes[i][j] - u * slopes[i + 1][j])
    }
    return result
  }
}
