import { useMemo, useRef, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CanvasTexture, Group, SRGBColorSpace, Plane, Vector3, DoubleSide } from 'three'
import { building, elevation, towers } from '@/lib/building'
import { visits, type Visit } from '@/lib/visits'
import { state, useTour } from '@/lib/store'
import type { Config, Tower } from '@/lib/schemas'
import { Batch, Instances, ignore } from '../Batch'
import { buildSkin, envelope } from './terraces'
import { Facade, fretwork } from './Facade'
import { bandFragment, bandVertex } from './exteriorLight'

const bronze = '#977758',
  ink = '#142633',
  sand = '#dbcfbb'
function plinth(doors: Visit[]) {
  const touring = doors.length > 0
  const b = new Batch(),
    { width, depth } = building.podium.footprint
  const h = elevation(towers[0], building.podium.levels)
  for (const y of [0.18, towers[0].groundFloorHeight - 0.3, h]) {
    const thickness = y === h ? 0.31 : 0.24
    // Keep the trim outside the glazed lobby. A full-depth slab would
    // block the view out of the side windows during the last few metres.
    const z = touring ? depth / 2 : 0,
      span = touring ? 0 : depth
    b.box(sand, 0, y, z, width + 1.6, thickness, span + 1.46)
    b.add('glow', '#f7bd70', 0, y - thickness * 0.5 - 0.056, z, width + 1.42, 0.105, span + 1.43)
    b.box(ink, 0, y - 0.259, z, width + 1.18, 0.1, span + 1.12)
  }
  for (const side of [1, -1]) {
    if (touring && side < 0) continue
    for (let x = -width / 2; x <= width / 2; x += 2.5) {
      if (side > 0 && doors.some((o) => Math.abs(x - o.x) < o.w + 0.17)) continue
      b.box(bronze, x, h * 0.5, side * depth * 0.5, 0.195, h, 0.59)
      b.add('glow', '#f7bf78', x + 0.04, h * 0.5, side * (depth * 0.5 + 0.305), 0.05, h - 0.6, 0.045)
    }
    if (!touring)
      for (let z = -depth * 0.5; z <= depth * 0.5; z += 2.5)
        b.box(sand, (side * width) / 2, h / 2, z, 0.48, h, 0.18)
  }
  for (const t of towers) {
    b.at(t.position[0], 0, depth / 2)
    b.box(sand, 0, 0.14, 2.6, 13, 0.44, 6.6)
    for (let i = 0; i < 4; i++) b.box('#ac987d', 0, 0.3 - i * 0.09, 6 + i * 0.46, 13, 0.12, 0.58)
    b.box(ink, 0, 6.35, 2.72, 13, 0.7, 6.1)
    b.box(bronze, 0, 6.728, 2.72, 13.08, 0.057, 6.15)
    for (const x of [-4.5, 4.5]) b.add('glow', '#e8bf86', x, 6.35, 5.782, 3.2, 0.022, 0.028)
    for (let i = 0; i < 4; i++)
      b.add('glow', '#f6c37c', 0, 0.319 - i * 0.09, 6.297 + i * 0.46, 12.94, 0.022, 0.023)
    for (let x = -6; x < 6.1; x += 1.2) b.box('#635950', x, 0.358, 2.96, 0.011, 0.013, 5.49)
    for (let z = 0.5; z < 6; z += 1.2) b.box('#635950', 0, 0.358, z, 12.98, 0.012, 0.011)
    b.add('glow', '#ffc573', 0, 5.97, 2.72, 12.89, 0.077, 6.06)
    b.box(bronze, 0, 5.89, 2.55, 12.56, 0.099, 5.88)
    for (let x = -6; x <= 6; x += 0.6) b.add('glow', '#e3ab61', x, 5.824, 2.66, 0.025, 0.044, 5.18)
    for (const side of [-1, 1]) {
      b.box(sand, side * 5.65, 3.1, 5.11, 0.62, 5.9, 0.46)
      for (let k = -3; k <= 3; k++)
        b.box('#876c4d', side * 5.65 + k * 0.082, 3.1, 5.342, 0.03, 5.86, 0.062)
      b.box('#846846', side * 5.65, 0.52, 5.11, 0.66, 0.38, 0.54)
      b.box('#1f3139', side * 4.81, 2.97, 0.16, 1.3, 5.67, 0.45)
      for (let j = -7; j <= 7; j++)
        b.box('#967254', side * 4.81 + j * 0.078, 2.97, 0.42, 0.025, 5.65, 0.11)
      b.box('#403324', side * 4.83, 2.88, 0.53, 0.29, 2.13, 0.25)
      b.add('glow', '#ffcf80', side * 4.83, 2.88, 0.671, 0.19, 2.04, 0.08)
      for (const z of [6.12, 6.84, 7.56])
        b.box(bronze, side * 6.16, 0.72 - (z - 6.12) * 0.2, z, 0.058, 0.96, 0.055)
      b.box('#c7aa7d', side * 6.16, 1.15, 6.86, 0.067, 0.066, 1.65, [0.19, 0, 0])
      b.add('glow', '#ffc577', side * 5.65, 3.1, 5.389, 0.057, 5.78, 0.06)
    }
  }
  return b
}

function Sign({ config }: { config: Config }) {
  const lang = useTour((s) => s.lang)
  const map = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.font = '500 84px Arial'
    ctx.fillStyle = '#ffe3ac'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.direction = lang === 'ar' ? 'rtl' : 'ltr'
    ctx.fillText(lang === 'ar' ? config.label.ar : 'T O W E R   ' + config.id, 512, 68)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 4
    return texture
  }, [config, lang])
  useEffect(() => () => map.dispose(), [map])
  return (
    <mesh
      position={[config.position[0], 6.35, building.podium.footprint.depth * 0.5 + 5.79]}
      raycast={ignore}
    >
      <planeGeometry args={[5.15, 0.644]} />
      <meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}
function Block({
  t,
  openings,
  guided,
  pattern,
}: {
  t: Config
  openings: Visit[]
  guided?: Tower
  pattern: CanvasTexture
}) {
  const ref = useRef<Group>(null!)
  const dark = useTour((s) => s.layers.includes('night'))
  const uniforms = useMemo(() => ({ dusk: { value: Number(dark) } }), [dark])
  const skin = useMemo(() => buildSkin(t), [t])
  const planes = useMemo(() => [new Plane(new Vector3(0, 0, 1), 1000)], [])
  const front = t.position[2] + t.footprint.depth / 2
  useEffect(
    () => () => {
      skin.glass.dispose()
      skin.concrete.dispose()
      skin.foliage.dispose()
    },
    [skin],
  )
  useFrame(({ camera }) => {
    const p = camera.position
    // Clear the far wall seen through side windows during a close approach.
    // Keep the front of the building intact until the camera crosses the glass.
    planes[0].constant =
      guided === t.id &&
      !state().departure &&
      p.z < front + 15 &&
      p.z > front &&
      p.y > elevation(t, building.podium.levels)
        ? -front + 0.018
        : 1000
    const atPodium =
      p.y < elevation(t, building.podium.levels) && p.z < building.podium.footprint.depth / 2 + 7
    ref.current.visible =
      !guided ||
      state().departure !== null ||
      !(atPodium || (guided === t.id && p.z < t.position[2] + t.footprint.depth / 2 + 0.28))
  })
  const { x, z } = envelope(t)
  return (
    <group ref={ref} position={[x, t.position[1], z]} rotation-y={t.rotationY}>
      <Facade config={t} openings={openings} shell={skin.glass} pattern={pattern} planes={planes} />
      <mesh geometry={skin.concrete} raycast={ignore}>
        <shaderMaterial
          uniforms={uniforms}
          clipping
          clippingPlanes={planes}
          vertexColors
          vertexShader={bandVertex}
          fragmentShader={bandFragment}
        />
      </mesh>
      <Instances batch={skin.rail} />
      <mesh geometry={skin.foliage} raycast={ignore}>
        <meshStandardMaterial side={DoubleSide} vertexColors roughness={0.86} clippingPlanes={planes} />
      </mesh>
    </group>
  )
}
export default function Exterior({ guided }: { guided?: Tower }) {
  const ref = useRef<Group>(null!)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    if (!guided) return
    const previous = gl.localClippingEnabled
    gl.localClippingEnabled = true
    return () => {
      gl.localClippingEnabled = previous
    }
  }, [gl, guided])
  const openings = useMemo(() => {
    const route = guided ? visits[guided] : []
    return {
      ground: route.filter((r) => r.podium),
      A: route.filter((r) => !r.podium && r.tower === 'A'),
      B: route.filter((r) => !r.podium && r.tower === 'B'),
    }
  }, [guided])
  const pattern = useMemo(fretwork, [])
  useEffect(() => () => pattern.dispose(), [pattern])
  const base = useMemo(() => plinth(openings.ground), [openings])
  useFrame(({ camera }) => {
    ref.current.visible =
      !guided ||
      state().departure !== null ||
      camera.position.z > building.podium.footprint.depth / 2 + 0.12 ||
      camera.position.y > elevation(towers[0], building.podium.levels)
  })
  return (
    <>
      <group ref={ref}>
        <Facade openings={openings.ground} />
        <Instances batch={base} />
        {towers.map((t) => (
          <Sign key={t.id} config={t} />
        ))}
      </group>
      {towers.map((t) => (
        <Block t={t} pattern={pattern} key={t.id} openings={openings[t.id]} guided={guided} />
      ))}
    </>
  )
}
