import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import {
  CanvasTexture,
  Color,
  DoubleSide,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector2,
  Vector3,
  BackSide,
  LessDepth,
  type BufferGeometry,
} from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { Instances, ignore } from '../Batch'
import { state, useTour } from '@/lib/store'
import { streetscape, palmGeometry, coachwork, baseX, baseZ, turn, type Fleet } from './streetscape'
import { boulevard, daylight, streetVertex, neighbourhood } from './streetShaders'
import World from './World'
import { building, towers, elevation } from '@/lib/building'

function Copies({
  poses,
  children,
  geometry,
  colors,
  flat = false,
}: {
  poses: Fleet['palms']
  children: React.ReactNode
  geometry?: BufferGeometry
  colors?: string[]
  flat?: boolean
}) {
  const setup = useMemo(
    () => (mesh: InstancedMesh | null) => {
      if (!mesh) return
      const pos = new Vector3(),
        q = new Quaternion(),
        scale = new Vector3(),
        m = new Matrix4()
      poses.forEach(([x, y, z, w, h, d, yaw], i) => {
        q.setFromEuler(new Euler(flat ? -Math.PI / 2 : 0, yaw, 0, 'YXZ'))
        mesh.setMatrixAt(i, m.compose(pos.set(x, y, z), q, scale.set(w, h, d)))
        if (colors) mesh.setColorAt(i, new Color(colors[i]))
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    },
    [colors, poses, flat],
  )
  return (
    <instancedMesh
      ref={setup}
      args={[geometry, undefined, poses.length]}
      raycast={ignore}
      frustumCulled={false}
    >
      {children}
    </instancedMesh>
  )
}

function contact() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 63)
  grad.addColorStop(0, '#06090fef')
  grad.addColorStop(0.49, '#10101ae1')
  grad.addColorStop(1, '#14141800')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}
const buildingVertex = `
varying vec3 wp;
varying vec3 localNormal;
void main(){
 wp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
 localNormal=mat3(instanceMatrix)*normal;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`

function Street() {
  const street = useMemo(streetscape, [])
  const trees = useMemo(palmGeometry, []),
    body = useMemo(coachwork, []),
    shade = useMemo(contact, [])
  const env = useLoader(HDRLoader, '/hdri/wasteland_clouds_2k.hdr')
  const evening = useTour((s) => s.layers.includes('night'))
  const atmosphere = useMemo(
    () => ({
      environment: { value: env },
      night: { value: evening ? 1 : 0 },
      origin: { value: new Vector2(baseX, baseZ) },
      rotation: { value: new Vector2(Math.cos(turn), -Math.sin(turn)) },
    }),
    [env, evening],
  )
  useEffect(
    () => () => {
      trees.dispose()
      body.dispose()
      shade.dispose()
    },
    [trees, body, shade],
  )
  return (
    <>
      <directionalLight color="#fff1d8" intensity={evening ? 0.2 : 2.06} position={[-29, 31, 70]} />
      <hemisphereLight args={['#cbdfff', '#f8ddba', evening ? 0.1 : 0.54]} />
      <mesh raycast={ignore} renderOrder={-3}>
        <sphereGeometry args={[1650, 48, 24]} />
        <shaderMaterial
          side={BackSide}
          depthWrite={false}
          vertexShader={streetVertex}
          fragmentShader={daylight}
          uniforms={atmosphere}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.092} raycast={ignore}>
        <planeGeometry args={[2100, 2100]} />
        <shaderMaterial uniforms={atmosphere} vertexShader={streetVertex} fragmentShader={boulevard} />
      </mesh>
      <Copies poses={street.structures}>
        <boxGeometry />
        <shaderMaterial
          vertexShader={buildingVertex}
          fragmentShader={neighbourhood}
          uniforms={atmosphere}
        />
      </Copies>
      <Copies poses={street.palms} geometry={trees}>
        <meshStandardMaterial vertexColors side={DoubleSide} roughness={0.81} />
      </Copies>
      <Copies poses={street.palms} geometry={trees}>
        <shaderMaterial
          transparent
          depthFunc={LessDepth}
          side={DoubleSide}
          vertexShader={`
        void main(){
          vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
          p.xz+=p.y*vec2(-.57,.43);
          p.y=-.072;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`}
          fragmentShader={`void main(){gl_FragColor=vec4(.08,.097,.154,.29);}`}
        />
      </Copies>
      <Copies poses={street.cars} colors={street.colors} geometry={body}>
        <meshStandardMaterial vertexColors side={DoubleSide} roughness={0.26} metalness={0.28} />
      </Copies>
      <Copies poses={street.shadows} flat>
        <planeGeometry />
        <meshBasicMaterial transparent depthWrite={false} map={shade} opacity={0.73} />
      </Copies>
      <Instances batch={street.b} />
      <Instances batch={street.planting} />
    </>
  )
}

// The existing marina through the side windows is part of the rooms. Swap
// the surroundings at the threshold, without moving or relighting their sets.
export default function Streetside({ tour = false }: { tour?: boolean }) {
  const outdoor = useRef<Group>(null!),
    marine = useRef<Group>(null!)
  useFrame(({ camera }) => {
    if (!tour) return
    const { z, y } = camera.position
    const tower = towers[0]
    const podium = y < elevation(tower, building.podium.levels)
    const threshold = podium
      ? building.podium.footprint.depth * 0.5 + 4
      : tower.footprint.depth * 0.5 + 4.9
    const indoors = state().departure === null && z < threshold
    outdoor.current.visible = !indoors
    marine.current.visible = indoors
  })
  return (
    <>
      <group ref={outdoor}>
        <Street />
      </group>
      {tour && (
        <group ref={marine}>
          <World />
        </group>
      )}
    </>
  )
}
