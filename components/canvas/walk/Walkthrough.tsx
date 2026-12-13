import { useMemo, useEffect, useLayoutEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CanvasTexture, SRGBColorSpace, Vector3, PerspectiveCamera } from 'three'
import { currentSpace, frame, useTour } from '@/lib/store'
import { findTower, elevation } from '@/lib/building'
import { random } from '@/lib/procedural/rng'
import { walkPath } from '../camera/paths'
import World from '../world/World'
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

function stone(fit: ReturnType<typeof fitOut>, carpet: boolean) {
  const [w, , d] = fit.dimensions
  const rand = random('stone')
  return texture(768, 1536, (c) => {
    c.scale(384 / w, 768 / d)
    c.translate(w, d)
    const light = c.createLinearGradient(-w, 0, w, 0)
    light.addColorStop(0, carpet ? '#353436' : '#645041')
    light.addColorStop(0.09, carpet ? '#4c4d4d' : '#a5886b')
    light.addColorStop(0.47, carpet ? '#757372' : '#bea186')
    light.addColorStop(0.88, carpet ? '#92867a' : '#ebd8c1')
    light.addColorStop(1, carpet ? '#797672' : '#beae9e')
    c.fillStyle = light
    c.fillRect(-w, -d, w * 2, d * 2)
    for (let i = 0; i < 50000; i++) {
      c.fillStyle = i % 2 ? '#3f2a1e16' : '#ffecd717'
      c.fillRect(w * (2 * rand() - 1), d * (2 * rand() - 1), rand() * 0.064, 0.014)
    }
    for (let x = -w; x < w; x += 1.34)
      for (let z = -d; z < d; z += 1.34) {
        c.lineWidth = 0.011
        c.strokeStyle = '#372a201e'
        c.strokeRect(x, z, 1.34, 1.34)
        c.fillStyle = 'rgba(71,46,28,' + rand() * 0.07 + ')'
        c.fillRect(x, z, 1.34, 1.34)
      }
    c.save()
    c.transform(1, -0.56, 0, 1, 0, 0)
    for (let z = -d - 3; z < d + 3; z += 1.84) {
      const sun = c.createLinearGradient(-1, 0, w, 0)
      sun.addColorStop(0, '#ffd69800')
      sun.addColorStop(0.7, '#fff0c958')
      sun.addColorStop(1, '#faf2ef0c')
      c.fillStyle = sun
      c.fillRect(-1, z, w + 1, 1.656)
    }
    c.restore()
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
export default function Walkthrough() {
  const s = useTour()
  const { level, space } = currentSpace(s)
  const { tower, reduced } = s
  const fit = useMemo(() => fitOut(space, tower), [space, tower])
  const carpet = space === 'boardroom' || space === 'business-lounge' || space === 'office-standard'
  const map = useMemo(() => stone(fit, carpet), [fit, carpet])
  const { camera, size, invalidate } = useThree()
  const [eye, target] = useMemo(() => [new Vector3(), new Vector3()], [])
  useEffect(() => () => map.dispose(), [map])
  useLayoutEffect(() => {
    const cam = camera as PerspectiveCamera
    cam.clearViewOffset()
    cam.fov = Math.max(
      49,
      Math.min(83, (2 * Math.atan((0.89 * size.height) / size.width) * 180) / Math.PI),
    )
    cam.updateProjectionMatrix()
    invalidate()
  }, [camera, size, invalidate, fit])
  useFrame(() => {
    walkPath(space, reduced ? 0.28 : frame.inRoom, eye, target)
    camera.position.copy(eye)
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }, -1)
  const [w, , d] = fit.dimensions
  return (
    <>
      <hemisphereLight args={['#c0d9ff', '#d79778', 1.36]} />
      <directionalLight position={[25, 42, -50]} intensity={1.85} color="#ffcea3" />
      <fogExp2 attach="fog" args={['#e9ad9a', 0.00114]} />
      <group rotation-y={-Math.PI / 2} position={[44, -elevation(findTower(tower), level) - 0.13, 0]}>
        <World />
      </group>
      <Finishes batch={fit.batch} dimensions={fit.dimensions} />
      <mesh rotation-x={-Math.PI / 2} raycast={ignore}>
        <planeGeometry args={[2 * w, 2 * d]} />
        <meshBasicMaterial map={map} toneMapped={false} />
      </mesh>
      {fit.signs.map((sign, i) => (
        <Inlay sign={sign} key={space + i} />
      ))}
    </>
  )
}
