import { Color, Euler, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three'
import { avenue, turn } from './streetscape'

type Walker = {
  x: number
  z: number
  y: number
  yaw: number
  speed: number
  scale: number
  style: number
  skin: string
  coat: string
  trousers: string
  phase: number
}
const coats = ['#244052', '#f8f4eb', '#222230', '#b77649', '#e2cfac', '#315f62', '#485165', '#faf4df']
const skins = ['#854d32', '#cb8056', '#9c6045', '#c98e73', '#b87549']
export function promenade() {
  const walkers: Walker[] = []
  function person(x: number, z: number, yaw: number, speed: number, style: number, y = -0.09) {
    const i = walkers.length
    walkers.push({
      x,
      z,
      y,
      yaw,
      speed,
      style,
      scale: 0.928 + ((i * 7) % 9) * 0.017,
      skin: skins[i % skins.length],
      coat: coats[style],
      trousers: i % 3 ? '#202633' : '#645044',
      phase: (i * 0.38196) % 1,
    })
  }
  // Separate walking lines leave the stairs and the furniture clear.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      const x = (i - 6) * 17.5 + (side > 0 ? -3 : 5.4) + Math.sin(i * 4.33) * 4
      person(
        x,
        side > 0 ? 36.28 : 37.84,
        (side * Math.PI) / 2,
        side > 0 ? 1.19 : 1.36,
        (i * 3 + side + 8) % 8,
      )
    }
    for (let j = 0; j < 8; j++) {
      const [x, z] = avenue(side * 13.22, 18 + j * 19)
      person(x, z, turn + (side > 0 ? Math.PI : 0), 1.22, (j + 2) % 8)
    }
    // Groups under the two entrance canopies.
    person(side * 24.45, 28.62, side * 1.22, 0, 1, 0.36)
    person(side * 25.56, 28.94, -side * 1.91, 0, 0, 0.36)
    person(side * 31.7, 27.08, side * 0.38, 0, 2, 0.36)
    person(side * 32.1, 28.34, -side * 2.8, 0, 4, 0.36)
  }
  return walkers
}

const root = new Matrix4(),
  part = new Matrix4(),
  scale = new Vector3(),
  rot = new Euler(),
  q = new Quaternion(),
  pos = new Vector3(),
  tint = new Color()
const hair = '#211c1c',
  shoe = '#171719'
// Positive local Z faces forwards. In the support phase the foot moves
// backwards by exactly the distance the body travels over the pavement.
export function stride(phase: number) {
  const u = phase - Math.floor(phase)
  if (u < 0.5) return { z: 0.303 - 1.212 * u, lift: 0 }
  const t = 2 * u - 1
  return {
    z: 0.303 * (2 * t - 1) - 0.135 * Math.sin(Math.PI * 2 * t),
    lift: 0.124 * Math.sin(Math.PI * t) ** 2,
  }
}
export function walk(
  walkers: Walker[],
  limbs: InstancedMesh,
  clothes: InstancedMesh,
  time: number,
  shadow: (x: number, z: number, y: number) => void,
) {
  let segment = 0,
    garment = 0
  function shape(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    coat = false,
    yaw = 0,
  ) {
    q.setFromEuler(rot.set(angle, yaw, 0))
    part.compose(pos.set(x, y, z), q, scale.set(w, h, d)).premultiply(root)
    const mesh = coat ? clothes : limbs
    const id = coat ? garment++ : segment++
    mesh.setMatrixAt(id, part)
    if (!time) mesh.setColorAt(id, tint.set(color))
  }
  function bone(color: string, x: number, y: number, z: number, ey: number, ez: number, width: number) {
    shape(
      color,
      x,
      (y + ey) / 2,
      (z + ez) / 2,
      width,
      Math.hypot(y - ey, z - ez) + width * 0.64,
      width,
      Math.atan2(z - ez, y - ey),
    )
  }
  for (const w of walkers) {
    const { speed, yaw, style, coat, skin, trousers } = w
    const along = Math.abs(yaw) === Math.PI / 2
    let x = w.x,
      z = w.z
    if (speed && along) x = ((x + 120 + Math.sin(yaw) * ((time * speed) % 240) + 240) % 240) - 120
    if (speed && !along) {
      const sign = yaw === turn ? 1 : -1
      const s = (w.x - 54) * Math.sin(turn) + (w.z - 56) * Math.cos(turn)
      const dz = ((s - 18 + sign * ((time * speed) % 169) + 169) % 169) + 18 - s
      x += Math.sin(turn) * dz
      z += Math.cos(turn) * dz
    }
    const phase = w.phase + (time * speed) / (1.212 * w.scale)
    const swing = speed ? Math.cos(phase * 2 * Math.PI) : 0
    const bob = speed ? -0.021 * Math.cos(phase * 4 * Math.PI) : 0.004 * Math.sin(time * 2 + w.phase * 6)
    const hip = 0.895 + bob
    const long = style === 1 || style === 2
    const top = hip + 0.542
    const turnHead = 0.16 * Math.sin(w.phase * 21 + time * 0.94)
    root.makeRotationY(yaw).scale(scale.setScalar(w.scale)).setPosition(x, w.y, z)
    shadow(x, z, w.y)
    shape(coat, 0, hip + 0.243, 0.008, 0.42, 0.68, 0.264, 0.042, true, 0.09 * swing)
    if (long) shape(coat, 0, hip - 0.352, 0, 0.435, 0.87, 0.365, 0.035 * swing, true)
    shape(skin, 0, top + 0.039, 0, 0.126, 0.18, 0.126)
    shape(skin, 0, top + 0.194, 0.019, 0.196, 0.258, 0.218, 0, false, turnHead)
    shape(skin, 0.103 * Math.sin(turnHead), top + 0.183, 0.123, 0.041, 0.057, 0.041)
    for (const side of [-1, 1]) {
      const glasses = style === 0 || style === 4 || style === 7
      shape(
        glasses ? '#282625' : '#442918',
        0.107 * Math.sin(turnHead) + side * 0.042,
        top + 0.211,
        0.118 - side * 0.042 * Math.sin(turnHead),
        glasses ? 0.089 : 0.029,
        glasses ? 0.05 : 0.014,
        0.022,
        0,
        false,
        turnHead,
      )
    }
    const scarf = style === 1 ? '#f5f2e8' : style === 2 ? '#181924' : hair
    shape(scarf, 0, top + 0.259, -0.005, 0.218, 0.165, 0.241)
    shape(scarf, 0, top + 0.208, -0.069, 0.212, 0.195, 0.129)
    if (long) shape(scarf, 0, top + 0.1, -0.068, 0.254, 0.41, 0.18, 0.18)
    if (style === 1) shape(hair, 0, top + 0.283, 0.001, 0.228, 0.051, 0.248)
    if (style === 0 || style === 6) {
      shape('#dedbd1', 0, top - 0.071, 0.124, 0.085, 0.22, 0.036)
      shape('#6f3131', 0, top - 0.132, 0.141, 0.038, 0.234, 0.027)
    }
    for (const side of [-1, 1]) {
      const ankle = speed ? stride(phase + (side === 1 ? 0.5 : 0)) : { z: side * 0.067, lift: 0 }
      const ax = side * 0.09,
        ay = 0.084 + ankle.lift
      // Solve two equal leg segments in the sagittal plane.
      const dy = hip - ay,
        length = Math.hypot(dy, ankle.z)
      const bend = Math.sqrt(Math.max(0, 0.434 ** 2 - (length * length) / 4))
      const ky = (hip + ay) / 2 + (bend * ankle.z) / length,
        kz = ankle.z * 0.5 + (bend * dy) / length
      if (!long) {
        bone(trousers, ax, hip, 0, ky, kz, 0.171)
        bone(trousers, ax, ky, kz, ay, ankle.z, 0.132)
      }
      shape(shoe, ax, ay - 0.031, ankle.z + 0.05, 0.124, 0.109, 0.254)
      const gesture = !speed && side === -1 ? 0.5 + 0.5 * Math.sin(time * 1.74 + w.phase * 27) : 0
      const wrist = swing * side * 0.23 + 0.32 * gesture
      const elbow = top - 0.251,
        ez = wrist * 0.58 - 0.046 - gesture * 0.08
      const hand = top - 0.53 + Math.abs(wrist) * 0.39 + gesture * 0.188
      bone(coat, side * 0.21, top, 0.008, elbow, ez, 0.137)
      bone(coat, side * 0.215, elbow, ez, hand, wrist + 0.05, 0.113)
      shape(skin, side * 0.216, hand - 0.048, wrist + 0.053, 0.078, 0.135, 0.094)
      if (side === 1 && (style === 0 || style === 3)) {
        shape('#593326', 0.267, hand - 0.218, wrist + 0.05, 0.136, 0.303, 0.398)
        shape('#362a24', 0.252, hand - 0.076, wrist + 0.05, 0.056, 0.144, 0.145)
      }
    }
  }
  for (const [mesh, count] of [
    [limbs, segment],
    [clothes, garment],
  ] as const) {
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
    if (!time && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
}
