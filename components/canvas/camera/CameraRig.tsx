import { CameraControls } from '@react-three/drei'
import CameraControlsImpl from 'camera-controls'
import { useThree, useFrame } from '@react-three/fiber'
import { Box3, MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { useLayoutEffect, useRef } from 'react'
import { frame, isInside, roomsOf, state, useTour } from '@/lib/store'
import { bounds, inside as within } from '@/lib/procedural/polygon'
import { findTower, height } from '@/lib/building'

const action = CameraControlsImpl.ACTION
export default function CameraRig() {
  const ref = useRef<CameraControlsImpl>(null!),
    { size, camera: cam, invalidate } = useThree(),
    camera = cam as PerspectiveCamera
  const s = useTour()
  const { mode, room, view, level, tower, reduced, full } = s
  const inside = isInside(s),
    floor = inside,
    free = mode === 'explore'
  const small = size.width < 760,
    ratio = size.width / size.height
  const focus = useRef(new Vector3())
  const fov = useRef(35),
    offset = useRef(0),
    vertical = useRef(0),
    first = useRef(true),
    last = useRef(''),
    reset = useRef(0)
  const rtl = s.lang === 'ar'
  const resetId = useTour((v) => v.notice)
  useLayoutEffect(() => {
    const ctrl = ref.current
    const active = state()
    const t = findTower(tower)
    const immediate = first.current || reduced || last.current !== String(floor)
    last.current = String(floor)
    first.current = false
    fov.current = room ? 50 : 45
    offset.current = small ? 0 : (rtl ? 1 : -1) * (room ? 0.11 : free ? 0.087 : 0.025)
    vertical.current = small ? (room ? 0.125 : inside ? -0.077 : 0.02) : -0.018
    if (immediate) {
      camera.fov = fov.current
      camera.updateProjectionMatrix()
    }
    ctrl.smoothTime = 0.35
    ctrl.minPolarAngle = 0.03
    ctrl.maxPolarAngle = 1.44
    ctrl.setBoundary(new Box3(new Vector3(-2000, -70, -2000), new Vector3(2000, 1400, 2000)))
    ctrl.minDistance = 0.35
    ctrl.maxDistance = 1800
    const look = (p: Vector3, a: Vector3) => ctrl.setLookAt(p.x, p.y, p.z, a.x, a.y, a.z, !immediate)
    if (floor) {
      const current = roomsOf(active).find((r) => r.id === room)
      if (current) {
        const b = bounds(current.polygon)
        const close = new Vector3(b.x, 0.67, b.z)
        const distance = Math.max(2.25, (Math.max(b.w, b.d) * 0.82) / Math.min(1, ratio * 1.43))
        ctrl.maxDistance = distance * 2.2
        ctrl.maxPolarAngle = 1.36
        ctrl.minDistance = 1.5
        ctrl.setBoundary(
          new Box3(new Vector3(b.x0 - 1, 0.4, b.z0 - 1), new Vector3(b.x1 + 1, 2.2, b.z1 + 1)),
        )
        if (view) {
          look(new Vector3(b.x, 1.83, b.z1 - 3.3), new Vector3(b.x + 0.55, 1.72, b.z1 + 0.5))
        } else {
          const v = current.camera?.position ?? [b.x + 0.1, 2.3, b.z + 0.1]
          const dir = new Vector3(v[0] - b.x, 0, v[2] - b.z)
            .normalize()
            .applyAxisAngle(new Vector3(0, 1, 0), 0.32)
          const pos = dir.multiplyScalar(distance * 0.78).add(close)
          pos.y = distance * 0.66 + 1.9
          look(pos, close)
        }
      } else {
        const a = 0.41
        const k =
          ((small ? 1 : 1.06) *
            Math.max(1, 0.99 / ratio) *
            Math.max(t.footprint.width, t.footprint.depth)) /
          36
        ctrl.setBoundary(new Box3(new Vector3(-28, -0.5, -28), new Vector3(28, 4, 28)))
        ctrl.minDistance = 8
        ctrl.maxDistance = Math.max(135, 100 * k)
        ctrl.maxPolarAngle = 1.29
        look(new Vector3(38 * Math.sin(a) * k, 56 * k, 38 * Math.cos(a) * k), new Vector3(0, 0, 0))
      }
    } else if (free) {
      const h = height(t)
      ctrl.minDistance = 75
      ctrl.maxDistance = 765
      const target = new Vector3(t.position[0] * 0.55, h * 0.5, 0)
      look(
        new Vector3(86, 125, 217).multiplyScalar((Math.max(1, 0.9 / ratio) * h) / 139).add(target),
        target,
      )
    }
    invalidate()
  }, [
    camera,
    invalidate,
    ratio,
    floor,
    free,
    room,
    level,
    tower,
    view,
    reduced,
    small,
    rtl,
    full,
    inside,
    resetId,
  ])
  useFrame((_, dt) => {
    const ctrl = ref.current
    if (!ctrl) return
    if (frame.pan && inside && !room) {
      const [x, z] = frame.pan
      frame.pan = null
      ctrl.moveTo(x, 0, z, !reduced)
    }
    if (reset.current !== frame.reset) {
      reset.current = frame.reset
      ctrl.setLookAt(
        15.1 * Math.max(1, 0.99 / ratio),
        56 * Math.max(1, 0.99 / ratio),
        34.9 * Math.max(1, 0.99 / ratio),
        0,
        0,
        0,
        !reduced,
      )
    }
    if (room && camera.position.y < 3.05) {
      const r = roomsOf(state()).find((r) => r.id === room)
      if (r) {
        const b = bounds(r.polygon),
          p = camera.position
        p.x = MathUtils.clamp(p.x, b.x0 + 0.19, b.x1 - 0.19)
        p.z = MathUtils.clamp(p.z, b.z0 + 0.19, b.z1 - 0.19)
        for (let i = 0; i < 12 && !within(p.x, p.z, r.polygon); i++) {
          p.x = MathUtils.lerp(p.x, b.x, 0.18)
          p.z = MathUtils.lerp(p.z, b.z, 0.18)
        }
      }
    }
    const k = reduced ? 1 : 1 - Math.exp(-dt * 6.8)
    camera.fov = MathUtils.lerp(camera.fov, fov.current, k)
    camera.setViewOffset(
      size.width,
      size.height,
      offset.current * size.width,
      vertical.current * size.height,
      size.width,
      size.height,
    )
    if (free) {
      // Save the actual damped camera, including any orbit or pan.
      const p = camera.position
      const target = ctrl.getTarget(focus.current, false)
      frame.orbit = [
        p.x,
        p.y,
        p.z,
        target.x,
        target.y,
        target.z,
        camera.fov,
        offset.current,
        vertical.current,
      ]
    }
    frame.heading = ctrl.azimuthAngle
    const needle = document.getElementById('direction')
    if (needle) needle.style.transform = 'rotate(' + -frame.heading + 'rad)'
    if (Math.abs(camera.fov - fov.current) > 0.02) invalidate()
  })
  return (
    <CameraControls
      ref={ref}
      makeDefault
      enabled={free || inside}
      dollyToCursor={inside && !room}
      mouseButtons={{
        left: action.ROTATE,
        middle: action.DOLLY,
        right: action.TRUCK,
        wheel: action.DOLLY,
      }}
      touches={{ one: action.TOUCH_ROTATE, two: action.TOUCH_DOLLY_TRUCK, three: action.TOUCH_TRUCK }}
      onChange={() => invalidate()}
    />
  )
}
