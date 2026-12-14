import { BufferGeometry, Float32BufferAttribute } from 'three'

// Build one indexed skin for all four elevations. The wraparound glass,
// projected screens and the three visible faces of each glazing bar share
// one material, including its world-space door cutouts.
const glass = 0,
  reveal = 1,
  cap = 2,
  lattice = 3
const radius = 2.65
const pi = Math.PI
const layouts = [
  [0, 1, 1, 0, 1, 1, 1, 0, 0, 1, 1, 0],
  [0, 0, 1, 1, 1, 1, 0, 1, 1, 1, 0, 0],
  [0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0],
  [0, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0],
  [0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0],
]

export class CurtainWall {
  private positions: number[] = []
  private normals: number[] = []
  private uv: number[] = []
  private index: number[] = []

  tier(w: number, d: number, shift: number, y: number, top: number, index: number) {
    for (let side = 0; side < 4; side++) {
      const yaw = (side * pi) / 2,
        span = (side % 2 ? d : w) - 2 * radius,
        plane = (side % 2 ? w : d) / 2,
        c = Math.cos(yaw),
        s = Math.sin(yaw)
      const panes = Math.max(1, Math.round(span / 2.16)),
        pitch = span / panes

      // Each vertical strip has a continuous window coordinate around
      // the bend. The second texture coordinate identifies its surface.
      const edge = (u: number, z: number, angle: number, id: number, material: number) => {
        const x = shift + c * u + s * z,
          depth = c * z - s * u
        const nx = Math.sin(yaw + angle),
          nz = Math.cos(yaw + angle)
        this.positions.push(x, y, depth, x, top, depth)
        this.normals.push(nx, 0, nz, nx, 0, nz)
        this.uv.push(id, material, id, material)
      }
      const connect = () => {
        const i = this.positions.length / 3 - 4
        this.index.push(i, i + 2, i + 1, i + 1, i + 2, i + 3)
      }
      function strip(
        a: number,
        b: number,
        z1: number,
        z2: number,
        idA: number,
        idB: number,
        material: number,
      ) {
        const angle = Math.atan2(z1 - z2, b - a)
        edge(a, z1, angle, idA, material)
        edge(b, z2, angle, idB, material)
        connect()
      }
      strip(-span / 2, span / 2, plane, plane, 0, panes, glass)
      for (let i = 0; i <= 10; i++) {
        const angle = (i * pi) / 20
        edge(
          span / 2 + radius * Math.sin(angle),
          plane - radius * (1 - Math.cos(angle)),
          angle,
          panes + i / 5,
          glass,
        )
        if (i) connect()
      }
      const pattern = layouts[(index + side * 2) % layouts.length]
      let screen = false
      for (let i = 0; i <= panes; i++) {
        const x = i * pitch - span / 2
        const next = i < panes && !!pattern[Math.floor((i / panes) * pattern.length)]
        const depth = plane + (screen || next ? 0.335 : 0.164)
        const h = screen === next ? 0.054 : 0.078
        strip(x - h, x - h, plane, depth, i, i, reveal)
        strip(x - h, x + h, depth, depth, i, i, cap)
        strip(x + h, x + h, depth, plane, i, i, reveal)
        if (next)
          strip(
            x + h,
            x + pitch - 0.054,
            plane + 0.292,
            plane + 0.292,
            x + h,
            x + pitch - 0.054,
            lattice,
          )
        screen = next
      }
    }
  }

  geometry() {
    const mesh = new BufferGeometry()
    mesh.setIndex(this.index)
    mesh.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    mesh.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    mesh.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    return mesh
  }
}
