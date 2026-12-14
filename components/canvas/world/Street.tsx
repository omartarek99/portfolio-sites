import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CanvasTexture,
  Color,
  DoubleSide,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Quaternion,
  type ShaderMaterial,
  Vector2,
  Vector3,
  BackSide,
  LessDepth,
  type BufferGeometry,
} from 'three'
import { Instances, ignore } from '../Batch'
import { state, useTour } from '@/lib/store'
import StreetLife from './StreetLife'
import { streetscape, palmGeometry, baseX, baseZ, turn, type Fleet } from './streetscape'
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
    <instancedMesh ref={setup} args={[geometry, undefined, poses.length]} raycast={ignore}>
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
varying vec2 frontage;
varying float design;
void main(){
 wp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
 localNormal=mat3(instanceMatrix)*normal;
 vec3 scaleM=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 frontage=vec2(abs(normal.x)>.5 ? position.z*scaleM.z : position.x*scaleM.x,wp.y);
 design=fract(dot(instanceMatrix[3].xz,vec2(.1344,.3167)));
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`

function Street({ outdoor }: { outdoor: React.RefObject<Group> }) {
  const street = useMemo(streetscape, [])
  const trees = useMemo(palmGeometry, []),
    shade = useMemo(contact, [])
  const evening = useTour((s) => s.layers.includes('night'))
  const atmosphere = useMemo(
    () => ({
      night: { value: evening ? 1 : 0 },
      drift: { value: 0 },
      origin: { value: new Vector2(baseX, baseZ) },
      rotation: { value: new Vector2(Math.cos(turn), -Math.sin(turn)) },
    }),
    [evening],
  )
  const sky = useRef<ShaderMaterial>(null!)
  // Advance the breeze only on rendered frames, with no jump after idle.
  useFrame((_, dt) => {
    if (!state().reduced) sky.current.uniforms.drift.value += Math.min(dt, 0.05) * 0.013
  })
  useEffect(
    () => () => {
      trees.dispose()
      shade.dispose()
    },
    [trees, shade],
  )
  return (
    <>
      <mesh raycast={ignore} renderOrder={3}>
        <sphereGeometry args={[1650, 48, 24]} />
        <shaderMaterial
          ref={sky}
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
      <StreetLife street={street} shade={shade} outdoor={outdoor} />
      <Copies poses={street.shadows} flat>
        <planeGeometry />
        <meshBasicMaterial transparent depthWrite={false} map={shade} opacity={0.73} />
      </Copies>
      <Instances batch={street.b} />
      <Instances batch={street.planting} />
    </>
  )
}

// The street gives way to the marina at the window. Both environments
// share their daylight and the lights stay mounted across the threshold.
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
  }, -1)
  return (
    <>
      <group ref={outdoor}>
        <Street outdoor={outdoor} />
      </group>
      {tour && (
        <group ref={marine}>
          <World />
        </group>
      )}
    </>
  )
}
