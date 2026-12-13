import { Vector3, MathUtils } from 'three'
import { visits, enterAt, leaveAt, type Pose } from '@/lib/visits'
import type { Tower } from '@/lib/schemas'
import { walkPath } from './paths'

// One camera, in world metres, from the harbour through every doorway.
// Progress is expressed in rooms. Whole numbers after 0 are the midpoints
// of the lifts between floors, where both openings can be seen together.
type Key = { at: number; pose: Pose }
export const insideAt = (i: number) => (i === 0 ? 0.41 : 0.26)
export const walkEnd = 0.735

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
  const wide = MathUtils.clamp(aspect, 1, 1.9)
  const dx = compact ? 0 : (rtl ? 1 : -1) * Math.min(0.213, 0.09 + 0.072 * wide)
  const dy = compact ? 0.1 : -0.051
  const openingFov = compact ? Math.max(71.5, MathUtils.radToDeg(2 * Math.atan(0.27 / aspect))) : 60.5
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
    key(0.126, x - 27, 27, 126, x - 1.5, 26, 15, compact ? 64 : 50, dx * 0.19, dy * 0.27)
  } else {
    // Stand in the boulevard and follow its centre toward the junction.
    key(0, compact ? -119 : -90, 5.4, compact ? 201 : 157, 0, compact ? 62 : 60, 0, openingFov, dx, dy)
    key(0.068, -72, 6.8, 125, x * 0.51, 47, 5, compact ? 70 : 58, dx * 0.71, dy * 0.62)
    key(0.126, -45.2, 7.9, 81, x - 3.5, 19, 15, compact ? 66 : 52, dx * 0.22, dy * 0.23)
    if (tower === 'B') key(0.168, -1.5, 6.38, 59, x, 7.22, 20, compact ? 64 : 49, 0, 0)
  }
  key(0.202, x - 3.9, 4.62, 52, x, 3.19, 21, compact ? 62 : 43, 0, 0)
  key(0.25, x - 0.68, 2.65, 33.6, x, 2.44, 19, compact ? 68 : 46, 0, 0)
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
    if (i > 0) {
      key(i + 0.091, x - 1.2, y + 2.23, front + 12.6, x, y + 1.87, front - 3, compact ? 68 : 46, 0, 0)
    }
    key(i + enterAt(i), x, y + 1.67, front, x, y + 1.61, center - 1, roomFov, 0, 0)
    for (let j = 0; j <= 8; j++) enter(at + ((end - at) * j) / 8, j / 8)
    if (last) return
    // Back out on the same clear aisle, looking into the room. Then swing
    // away from the wall before ascending and meeting the following window.
    for (let j = 1; j <= 5; j++) enter(end + (0.084 * j) / 5, 1 - j / 5)
    key(i + leaveAt, x + 0.22, y + 1.68, front, x, y + 1.58, center - 0.8, roomFov, 0, 0)
    const next = rooms[i + 1],
      lift = next.y - y
    key(i + 0.911, x + 1.4, y + 2.3, front + 12.6, x, y + 1.97, front - 3, compact ? 68 : 46, 0, 0)
    const mid = (x + next.x) * 0.5,
      orbit = i % 2 === 0 ? 1 : -1
    key(
      i + 1,
      mid + orbit * (7 + lift * 0.14),
      y + lift * 0.5 + 3,
      Math.max(front, next.front) + 16 + lift * 0.78,
      mid,
      y + lift * 0.5 + 1.7,
      (front + next.front) * 0.5,
      compact ? 64 : 51,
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
