import { useLayoutEffect, useRef } from 'react'
import { Color, DoubleSide, Euler, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three'

export type Shape =
  | 'timber'
  | 'marble'
  | 'brass'
  | 'soft'
  | 'leaf'
  | 'bulb'
  | 'box'
  | 'round'
  | 'cone'
  | 'glow'
  | 'glass'
  | 'shade'
type Instance = { matrix: Matrix4; color: Color }
type Rotation = number | [number, number, number]
export class Batch {
  groups = new Map<Shape, Instance[]>()
  transform = new Matrix4()
  at(x: number, y: number, z: number, yaw = 0, scale = 1) {
    this.transform
      .makeRotationY(yaw)
      .scale(new Vector3(scale, scale, scale))
      .setPosition(x, y, z)
    return this
  }
  add(
    shape: Shape,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rot: Rotation = 0,
  ) {
    const angles = typeof rot === 'number' ? new Euler(0, rot, 0) : new Euler(...rot)
    const m = new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion().setFromEuler(angles),
      new Vector3(w, h, d),
    )
    if (!this.groups.has(shape)) this.groups.set(shape, [])
    this.groups.get(shape)!.push({ matrix: m.premultiply(this.transform), color: new Color(color) })
  }
  box = (...args: Parameters<typeof this.block>) => this.block(...args)
  private block(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r: Rotation = 0,
  ) {
    this.add('box', c, x, y, z, w, h, d, r)
  }
}
export const ignore = () => {}
function Group({ items, shape, shadow }: { items: Instance[]; shape: Shape; shadow: boolean }) {
  const ref = useRef<InstancedMesh>(null!)
  useLayoutEffect(() => {
    const mesh = ref.current
    items.forEach((obj, i) => {
      mesh.setMatrixAt(i, obj.matrix)
      mesh.setColorAt(i, obj.color)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [items])
  return (
    <instancedMesh
      raycast={ignore}
      ref={ref}
      args={[undefined, undefined, items.length]}
      frustumCulled={false}
      castShadow={shadow && shape !== 'glass' && shape !== 'shade'}
      receiveShadow={shadow}
    >
      {shape === 'leaf' ? (
        <sphereGeometry args={[0.5, 7, 5]} />
      ) : shape === 'round' ? (
        <cylinderGeometry args={[0.5, 0.5, 1, 16]} />
      ) : shape === 'cone' ? (
        <cylinderGeometry args={[0.03, 0.5, 1, 7]} />
      ) : (
        <boxGeometry />
      )}
      {shape === 'glow' ? (
        <meshBasicMaterial color={[2.8, 2.2, 1.5]} />
      ) : shape === 'glass' ? (
        <meshStandardMaterial
          transparent
          opacity={0.27}
          depthWrite={false}
          roughness={0.15}
          metalness={0.35}
          side={DoubleSide}
        />
      ) : shape === 'shade' ? (
        <meshBasicMaterial transparent opacity={0.16} depthWrite={false} />
      ) : (
        <meshStandardMaterial roughness={0.69} metalness={0.12} />
      )}
    </instancedMesh>
  )
}
export function Instances({ batch, shadow = false }: { batch: Batch; shadow?: boolean }) {
  return (
    <>
      {Array.from(batch.groups, ([shape, items]) => (
        <Group key={shape + items.length} shape={shape} items={items} shadow={shadow} />
      ))}
    </>
  )
}
