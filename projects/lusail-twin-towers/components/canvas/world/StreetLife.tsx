import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  Color,
  DoubleSide,
  Euler,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector2,
  Vector3,
  type Group,
  type Texture,
} from 'three'
import { state, useTour } from '@/lib/store'
import { ignore } from '../Batch'
import type { Fleet } from './streetscape'
import { traffic, drive, vehicleGeometry, trafficVertex, trafficFragment } from './traffic'
import { promenade, walk } from './pedestrians'

const outline = [
  [0.53, -0.5],
  [0.5, -0.39],
  [0.43, -0.05],
  [0.485, 0.31],
  [0.455, 0.41],
  [0.24, 0.5],
  [0, 0.5],
].map(([x, y]) => new Vector2(x, y))
export default function StreetLife({
  street,
  shade,
  outdoor,
}: {
  street: Fleet
  shade: Texture
  outdoor: RefObject<Group>
}) {
  const cars = useMemo(() => traffic(street), [street])
  const walkers = useMemo(promenade, [])
  const body = useMemo(() => vehicleGeometry(cars.length), [cars])
  const vehicles = useRef<InstancedMesh>(null!),
    limbs = useRef<InstancedMesh>(null!),
    clothes = useRef<InstancedMesh>(null!),
    shadows = useRef<InstancedMesh>(null!)
  const night = useTour((s) => s.layers.includes('night'))
  const uniforms = useMemo(() => ({ night: { value: Number(night) } }), [night])
  const time = useRef(0)
  const invalidate = useThree((s) => s.invalidate)
  const paused = useTour((s) => s.reduced || !!s.modal)
  useEffect(() => {
    if (paused) return
    const resume = () => {
      if (!document.hidden) invalidate()
    }
    resume()
    document.addEventListener('visibilitychange', resume)
    return () => document.removeEventListener('visibilitychange', resume)
  }, [paused, invalidate])
  const update = useMemo(() => {
    const m = new Matrix4(),
      p = new Vector3(),
      rot = new Euler(),
      q = new Quaternion(),
      scale = new Vector3()
    let index = 0
    function shadow(x: number, y: number, z: number, w: number, d: number, yaw = 0) {
      q.setFromEuler(rot.set(-Math.PI / 2, yaw, 0, 'YXZ'))
      shadows.current.setMatrixAt(index++, m.compose(p.set(x, y, z), q, scale.set(w, d, 1)))
    }
    function foot(x: number, z: number, y: number) {
      shadow(x, y + 0.013, z, 0.75, 0.65)
      shadow(x - 0.48, y + 0.015, z + 0.36, 0.66, 2.56, -0.925)
    }
    return (t: number) => {
      index = 0
      const spin = body.getAttribute('spin')
      cars.forEach((car, i) => {
        spin.setX(i, drive(car, t))
        const { pos, yaw, w, h, d } = car
        q.setFromEuler(rot.set(0, yaw, 0))
        vehicles.current.setMatrixAt(i, m.compose(pos, q, scale.set(w, h, d)))
        if (!t) vehicles.current.setColorAt(i, new Color(car.color))
        shadow(pos.x, -0.069, pos.z, 3.35 * w, 6.55 * d, yaw)
        shadow(pos.x - 0.46, -0.07, pos.z + 0.35, 3.83 * w, 7.04 * d, yaw)
      })
      spin.needsUpdate = true
      vehicles.current.instanceMatrix.needsUpdate = true
      if (!t && vehicles.current.instanceColor) vehicles.current.instanceColor.needsUpdate = true
      walk(walkers, limbs.current, clothes.current, t, foot)
      shadows.current.instanceMatrix.needsUpdate = true
    }
  }, [body, cars, walkers])
  useLayoutEffect(() => {
    time.current = 0
    update(0)
  }, [update])
  useEffect(() => () => body.dispose(), [body])
  useFrame(({ camera }, dt) => {
    const s = state()
    // The skyline opening, interior rooms and gallery stay on demand.
    if (!outdoor.current?.visible || paused || document.hidden) return
    if (s.mode === 'cinematic' && (camera.position.z > 192 || camera.position.y > 48)) return
    time.current += Math.min(dt, 0.055)
    update(time.current)
    invalidate()
  })
  return (
    <>
      <instancedMesh
        ref={vehicles}
        args={[body, undefined, cars.length]}
        frustumCulled={false}
        raycast={ignore}
      >
        <shaderMaterial
          vertexColors
          side={DoubleSide}
          uniforms={uniforms}
          vertexShader={trafficVertex}
          fragmentShader={trafficFragment}
        />
      </instancedMesh>
      <instancedMesh
        ref={limbs}
        args={[undefined, undefined, walkers.length * 24]}
        frustumCulled={false}
        raycast={ignore}
      >
        <sphereGeometry args={[0.5, 9, 7]} />
        <meshStandardMaterial roughness={0.86} />
      </instancedMesh>
      <instancedMesh
        ref={clothes}
        args={[undefined, undefined, walkers.length * 2]}
        frustumCulled={false}
        raycast={ignore}
      >
        <latheGeometry args={[outline, 12]} />
        <meshStandardMaterial roughness={0.94} />
      </instancedMesh>
      <instancedMesh
        ref={shadows}
        args={[undefined, undefined, (cars.length + walkers.length) * 2]}
        frustumCulled={false}
        raycast={ignore}
      >
        <planeGeometry />
        <meshBasicMaterial transparent depthWrite={false} map={shade} opacity={night ? 0.45 : 0.87} />
      </instancedMesh>
    </>
  )
}
