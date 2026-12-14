import { useShallow } from 'zustand/react/shallow'
import { memo, useMemo, useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  CanvasTexture,
  SRGBColorSpace,
  Vector3,
  PerspectiveCamera,
  Group,
  MathUtils,
  MeshStandardMaterial,
} from 'three'
import { frame, useTour } from '@/lib/store'
import { towers, height } from '@/lib/building'
import { random } from '@/lib/procedural/rng'
import { flight, titleAt } from '../camera/flight'
import { visits, nearVisit, type Visit } from '@/lib/visits'
import Exterior from '../tower/Exterior'
import { envelope } from '../tower/terraces'
import Streetside from '../world/Street'
import { fitOut, type Sign } from './fitOut'
import { Finishes } from './Finishes'
import { ignore } from '../Batch'

function texture(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void) {
  const surface = document.createElement('canvas')
  surface.width = width
  surface.height = height
  draw(surface.getContext('2d')!)
  const map = new CanvasTexture(surface)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}
function Inlay({ sign }: { sign: Sign }) {
  const { x, y, z, width, yaw, text, kind } = sign
  const name = kind === 'name'
  const map = useMemo(
    () =>
      texture(768, 384, (c) => {
        if (!name) {
          c.fillStyle = '#ccb59b'
          c.fillRect(0, 0, 768, 384)
          c.fillStyle = kind === 'screen' ? '#142736' : '#e5d2b0'
          c.fillRect(6, 6, 756, 372)
          c.fillStyle = '#cd7845'
          c.beginPath()
          c.arc(531, 142, 82, 0, 7)
          c.fill()
          for (let i = 0; i < 4; i++) {
            c.fillStyle = ['#b2926d', '#546867', '#2b494d', '#182833'][i]
            c.beginPath()
            for (let j = 7; j < 762; j += 2)
              c.lineTo(j, 202 + i * 44 + Math.sin(i * 2 + j * 0.0086) * 39)
            c.lineTo(761, 377)
            c.lineTo(7, 377)
            c.fill()
          }
          if (kind === 'print') return
        } else {
          c.strokeStyle = '#ffd799'
          c.lineWidth = 4
          for (let i = -1; i <= 1; i++) {
            c.beginPath()
            c.moveTo(384 + i * 37 - 16, 167)
            c.lineTo(384 + i * 37 - 16, 91 + Math.abs(i) * 14)
            c.lineTo(384 + i * 37, 82 + Math.abs(i) * 14)
            c.lineTo(384 + i * 37 + 16, 91 + Math.abs(i) * 14)
            c.lineTo(384 + i * 37 + 16, 167)
            c.stroke()
          }
        }
        c.shadowColor = '#ffa54b'
        c.shadowBlur = 12
        c.textAlign = 'center'
        c.font = '58px Georgia,serif'
        c.fillStyle = '#ffe5b3'
        c.fillText(text, 384, name ? 254 : 168)
      }),
    [kind, name, text],
  )
  useEffect(() => () => map.dispose(), [map])
  return (
    <mesh position={[x, y, z]} rotation-y={yaw} raycast={ignore}>
      <planeGeometry args={[width, width * 0.5]} />
      <meshBasicMaterial map={map} transparent={name} depthWrite={!name} toneMapped={false} />
    </mesh>
  )
}

// Repeat one small, seeded grain tile. The lighting, joints and contact
// shadows still use the individual room dimensions.
let grain: HTMLCanvasElement | undefined
function floorGrain() {
  if (grain) return grain
  const tile = document.createElement('canvas')
  tile.width = tile.height = 256
  const c = tile.getContext('2d')!
  const rand = random('stone-grain')
  for (let i = 0; i < 2800; i++) {
    c.fillStyle = i % 2 ? '#3f2a1e16' : '#ffecd717'
    c.fillRect(rand() * 256, rand() * 256, rand() * 6, 1)
  }
  grain = tile
  return grain
}
function stone(fit: ReturnType<typeof fitOut>, carpet: boolean, dark: boolean, low: boolean) {
  const [w, , d] = fit.dimensions
  const rand = random('stone')
  const width = low ? 512 : 768
  return texture(width, width * 2, (c) => {
    c.scale((width * 0.5) / w, width / d)
    c.translate(w, d)
    const light = c.createLinearGradient(-w, 0, w, 0)
    light.addColorStop(0, carpet ? '#353436' : '#645041')
    light.addColorStop(0.09, carpet ? '#4c4d4d' : '#a5886b')
    light.addColorStop(0.47, carpet ? '#7c8487' : '#c5b59f')
    light.addColorStop(0.88, carpet ? '#9b9b97' : '#e4ded0')
    light.addColorStop(1, carpet ? '#797672' : '#beae9e')
    c.fillStyle = light
    c.fillRect(-w, -d, w * 2, d * 2)
    c.save()
    c.resetTransform()
    c.fillStyle = c.createPattern(floorGrain(), 'repeat')!
    c.fillRect(0, 0, width, width * 2)
    c.restore()
    // Bake the veins into the floor once, so fine lines use mipmaps
    // instead of shimmering when the camera looks along the surface.
    if (!carpet) {
      const vein = random('limestone')
      for (let i = 0; i < 52; i++) {
        const x = (vein() * 2 - 1) * w
        const z = (vein() * 2 - 1) * d
        c.beginPath()
        c.moveTo(x, z)
        let dz = 0
        for (let j = 1; j < 32; j++) {
          dz += (vein() - 0.5) * 0.081
          c.lineTo(x + j * 0.067, z + j * 0.031 + dz)
        }
        c.strokeStyle = i % 3 ? '#56463813' : '#fff9ea38'
        c.lineWidth = 0.008 + vein() * 0.015
        c.stroke()
      }
    }
    for (let x = -w; x < w; x += 1.34)
      for (let z = -d; z < d; z += 1.34) {
        c.lineWidth = 0.011
        c.strokeStyle = '#372a201e'
        c.strokeRect(x, z, 1.34, 1.34)
        c.fillStyle = 'rgba(71,46,28,' + rand() * 0.07 + ')'
        c.fillRect(x, z, 1.34, 1.34)
      }
    if (dark) {
      c.fillStyle = 'rgba(12,19,40,.36)'
      c.fillRect(-w, -d, w * 2, d * 2)
    } else {
      c.save()
      // Match the direction of the projected mullion shadows on furniture.
      c.transform(1, 0.56, 0, 1, 0, -w * 0.56)
      const reach = fit.dimensions[1] / 0.73
      const sun = c.createLinearGradient(w - reach, 0, w, 0)
      sun.addColorStop(0, '#fffdfa00')
      sun.addColorStop(0.08, '#fff9e283')
      sun.addColorStop(0.9, '#fffbe7ac')
      sun.addColorStop(1, '#e3f3fa66')
      c.fillStyle = sun
      for (let z = -d; z < d; z += 1.84) c.fillRect(w - reach, z - 0.84, reach, 1.68)
      c.restore()
    }
    for (const [x, z, rx, rz, opacity] of fit.shadows) {
      c.save()
      c.translate(x, z)
      c.scale(rx, rz)
      const shade = c.createRadialGradient(0, 0, 0.25, 0, 0, 1)
      shade.addColorStop(0, 'rgba(21,13,12,' + opacity + ')')
      shade.addColorStop(0.57, 'rgba(26,14,13,' + opacity * 0.76 + ')')
      shade.addColorStop(1, 'rgba(29,14,9,0)')
      c.fillStyle = shade
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
  })
}

// Frosted bronze and glass bays open towards their jambs on approach.
// The cabin and window share one transform, including at the podium.
function Entrance({ room }: { room: Visit }) {
  const { w, h, d } = room
  const left = useRef<Group>(null!),
    right = useRef<Group>(null!)
  const glass = useMemo(
    () =>
      new MeshStandardMaterial({
        color: '#658ca2',
        metalness: 0.36,
        roughness: 0.21,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      }),
    [],
  )
  useEffect(() => () => glass.dispose(), [glass])
  useFrame(({ camera }) => {
    const distance = Math.hypot(camera.position.z - room.front, camera.position.y - room.y - 1.68)
    const open = 1 - MathUtils.smoothstep(distance, 1.5, 10)
    glass.opacity = 0.07 + 0.55 * (1 - open)
    left.current.position.x = -w * (0.499 + open * 0.96)
    right.current.position.x = -left.current.position.x
  })
  return (
    <group position={[0, h / 2, d + 0.086]}>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * w, 0, 0]}>
            <boxGeometry args={[0.163, h + 0.1, 0.4]} />
            <meshStandardMaterial color="#9a734b" />
          </mesh>
          <mesh position={[side * w, 0, 0.219]}>
            <boxGeometry args={[0.032, h, 0.04]} />
            <meshBasicMaterial color={[2.8, 1.54, 0.62]} />
          </mesh>
          <group ref={side < 0 ? left : right}>
            <mesh material={glass}>
              <planeGeometry args={[w, h]} />
            </mesh>
            <mesh position={[-side * (w / 2 - 0.025), 0, 0.021]}>
              <boxGeometry args={[0.055, h, 0.068]} />
              <meshStandardMaterial color="#19232b" />
            </mesh>
            <mesh position={[0, h * 0.267, 0.029]}>
              <boxGeometry args={[w, 0.035, 0.053]} />
              <meshStandardMaterial color="#22364a" />
            </mesh>
          </group>
        </group>
      ))}
      <mesh position={[0, h * 0.5, 0.12]}>
        <boxGeometry args={[w * 2 + 0.21, 0.11, 0.28]} />
        <meshStandardMaterial color="#b98a56" />
      </mesh>
      <mesh position={[0, h * 0.5 - 0.065, 0.145]}>
        <boxGeometry args={[w * 2, 0.029, 0.19]} />
        <meshBasicMaterial color={[3.5, 1.88, 0.62]} />
      </mesh>
      <mesh position={[0, -h * 0.5, 0.014]}>
        <boxGeometry args={[w * 2 + 0.1, 0.086, 0.27]} />
        <meshStandardMaterial color="#947654" />
      </mesh>
    </group>
  )
}

const FurnishedRoom = memo(function FurnishedRoom({ room }: { room: Visit }) {
  const { space, tower, x, y, center, w, d } = room
  const fit = useMemo(() => fitOut(space, tower), [space, tower])
  const carpet = space === 'boardroom' || space === 'business-lounge' || space === 'office-standard'
  const dark = useTour((s) => s.layers.includes('night'))
  const low = useTour((s) => s.tier === 'low')
  const map = useMemo(() => stone(fit, carpet, dark, low), [fit, carpet, dark, low])
  useEffect(() => () => map.dispose(), [map])
  const ref = useRef<Group>(null!)
  useFrame(({ camera }) => {
    const p = camera.position
    // Only the occupied level should be visible from inside its windows.
    ref.current.visible =
      (p.y > y - 0.1 && p.y < y + room.h + 0.1) || (p.z > room.front + 2 && (p.z > 27 || p.y > 11.5))
  })
  return (
    <group ref={ref} position={[x, y, center]}>
      <Finishes batch={fit.batch} dimensions={fit.dimensions} />
      <mesh rotation-x={-Math.PI / 2} raycast={ignore}>
        <planeGeometry args={[2 * w, 2 * d]} />
        <meshBasicMaterial map={map} toneMapped={false} />
      </mesh>
      {fit.signs.map((sign, i) => (
        <Inlay sign={sign} key={space + i} />
      ))}
      <Entrance room={room} />
    </group>
  )
})

const StreetScene = memo(Streetside)
const Towers = memo(Exterior)

export default function Walkthrough() {
  const { tower, chapter, reduced, lang, departure } = useTour(
    useShallow(({ tower, chapter, reduced, lang, departure }) => ({
      tower,
      chapter: reduced ? chapter : Math.max(1, chapter),
      reduced,
      lang,
      departure,
    })),
  )
  const { camera, size, invalidate, gl, scene } = useThree()
  const tier = useTour((s) => s.tier)
  // The street camera initially culls most interior materials. Let the
  // driver prepare them before the viewer crosses the first threshold.
  useEffect(() => {
    if (!('requestIdleCallback' in window)) return
    const job = requestIdleCallback(() => {
      if (!gl.getContext().isContextLost()) void gl.compileAsync(scene, camera)
    })
    return () => cancelIdleCallback(job)
  }, [gl, scene, camera, tower, tier])
  const cam = camera as PerspectiveCamera
  const dark = useTour((s) => s.layers.includes('night'))
  const route = visits[tower]
  const sample = useMemo(
    () => flight(tower, size.width, size.height, lang === 'ar', departure),
    [tower, size.width, size.height, lang, departure],
  )
  const projected = useMemo(() => new Vector3(), [])
  useLayoutEffect(() => {
    frame.invalidate = invalidate
    invalidate()
    return () => {
      frame.invalidate = () => {}
      cam.clearViewOffset()
    }
  }, [cam, invalidate, sample])
  const gaze = useRef([0, 0])
  useFrame((_, dt) => {
    const travel = frame.progress * route.length
    // Keep the door and every interior key on the same clock for both
    // entries. Only the cinematic opening gets the title pullback.
    const progress = reduced
      ? chapter
        ? chapter - 1 + 0.51
        : titleAt * frame.reveal
      : departure || travel >= 0.202
        ? travel
        : titleAt * frame.reveal + travel * (1 - titleAt / 0.202)
    const [x, y, z, tx, ty, tz, fov, ox, oy] = sample(progress)
    const pan = reduced || departure ? 0 : 1 - MathUtils.smoothstep(progress, 0, 0.1)
    const offset = gaze.current
    for (let axis = 0; axis < 2; axis++) {
      const target = frame.parallax[axis]
      if (pan && Math.abs(offset[axis] - target) > 0.001) {
        offset[axis] = MathUtils.damp(offset[axis], target, 12, Math.min(dt, 0.04))
        invalidate()
      } else offset[axis] = target
    }
    cam.position.set(x + offset[0] * 2.8 * pan, y - offset[1] * 0.22 * pan, z)
    cam.fov = fov
    cam.setViewOffset(
      size.width,
      size.height,
      ox * size.width,
      oy * size.height,
      size.width,
      size.height,
    )
    cam.lookAt(tx, ty, tz)
    cam.updateMatrixWorld()
    if (travel === 0 && frame.reveal > 0 && size.width > 760 && size.width / size.height > 0.9)
      for (const t of towers) {
        const pin = document.querySelector<HTMLElement>('.beacon.' + t.id)
        if (pin) {
          projected
            .set(envelope(t).x, height(t) * (t.id === 'A' ? 0.686 : 0.588), envelope(t).z + 4)
            .project(cam)
          pin.style.left = (projected.x + 1) * 50 + '%'
          pin.style.top = (1 - projected.y) * 50 + '%'
        }
      }
  }, -2)
  return (
    <>
      <hemisphereLight args={['#dcf1ff', '#e1d7c9', dark ? 0.42 : 1.54]} />
      <directionalLight
        position={[-3, 47, 46]}
        intensity={dark ? 0.48 : 2.39}
        color={dark ? '#a8c0fa' : '#fff7e7'}
      />
      <StreetScene tour />
      <Towers guided={tower} />
      {route.map(
        (room) => nearVisit(room, chapter) && <FurnishedRoom key={tower + room.space} room={room} />,
      )}
    </>
  )
}
