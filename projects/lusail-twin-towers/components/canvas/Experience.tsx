import { memo, Suspense, useEffect, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Canvas, useThree, useFrame } from '@react-three/fiber'
import { AdaptiveDpr, PerformanceMonitor } from '@react-three/drei'
import {
  Bloom,
  DepthOfField,
  EffectComposer,
  Noise,
  SMAA,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { ACESFilmicToneMapping, NoToneMapping } from 'three'
import { isInside, patch, state, useTour } from '@/lib/store'
import { detect, lower } from '@/lib/quality'
import World, { Lighting } from './world/World'
import Streetside from './world/Street'
import TwinTowers from './tower/TwinTowers'
import CameraRig from './camera/CameraRig'
import Floor from './floor/Floor'
import Walkthrough from './walk/Walkthrough'
const Scene = memo(function Scene() {
  const s = useTour(
      useShallow(({ mode, exterior, tier, view, level }) => ({ mode, exterior, tier, view, level })),
    ),
    cinema = s.mode === 'cinematic',
    floor = isInside(s),
    xray = s.mode === 'explore' && !s.exterior
  const { gl, invalidate } = useThree()
  const pending = useRef(0)
  useEffect(() => {
    void detect(gl.getContext())
    const el = gl.domElement,
      onLoss = () => patch({ render: 'fallback' })
    el.addEventListener('webglcontextlost', onLoss)
    return () => {
      cancelAnimationFrame(pending.current)
      pending.current = 0
      el.removeEventListener('webglcontextlost', onLoss)
    }
  }, [gl])
  useEffect(() => {
    gl.toneMapping = s.tier === 'low' ? ACESFilmicToneMapping : NoToneMapping
    invalidate()
  }, [s.tier, gl, invalidate])
  useFrame(() => {
    if (!pending.current && state().render === 'loading') {
      pending.current = requestAnimationFrame(() => {
        pending.current = 0
        if (state().render === 'loading') patch({ render: 'webgl' })
      })
    }
    if (process.env.NEXT_PUBLIC_RENDER_STATS === '1') {
      gl.domElement.dataset.renderInfo = JSON.stringify({
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        ...gl.info.memory,
      })
    }
  })
  const high = s.tier === 'high'
  return (
    <>
      <PerformanceMonitor flipflops={2} onDecline={lower} bounds={() => [25, 55]} />
      <AdaptiveDpr pixelated={false} />
      {cinema ? (
        <Walkthrough />
      ) : (
        <>
          <CameraRig />
          <Lighting inside={floor} />
          {s.exterior && !floor && <Streetside />}
          {s.view && (
            <group position-y={-Math.max(30, s.level * 4)}>
              <World />
            </group>
          )}
          {floor ? <Floor /> : <TwinTowers xray={xray} split={false} />}
        </>
      )}
      {s.tier !== 'low' && (
        <EffectComposer multisampling={0} key={s.view ? 'view' : 'normal'}>
          <SMAA />
          <Bloom mipmapBlur luminanceThreshold={1} intensity={high ? 0.5 : 0.27} radius={0.57} />
          {s.view ? <DepthOfField focusDistance={0.004} focalLength={0.065} bokehScale={1.25} /> : <></>}
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette offset={0.3} darkness={0.47} />
          {high ? <Noise opacity={0.022} /> : <></>}
        </EffectComposer>
      )}
    </>
  )
})

export default memo(function Experience() {
  const { mode, tier, view, hover, reduced, layers } = useTour(
    useShallow(({ mode, tier, view, hover, reduced, layers }) => ({
      mode,
      tier,
      view,
      hover: !!hover,
      reduced,
      layers,
    })),
  )
  const moving = view || (layers.includes('amenities') && mode === 'floor')
  return (
    <div
      className={
        'world ' + (hover ? 'point ' : '') + (mode === 'cinematic' ? 'scripted' : 'interactive')
      }
    >
      <Canvas
        camera={{ fov: 35, position: [-139, 9, 437], near: 0.05, far: 2800 }}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        dpr={[1, tier === 'high' ? 2 : tier === 'medium' ? 1.5 : 1]}
        shadows={tier === 'high' ? 'percentage' : false}
        frameloop={moving && !reduced ? 'always' : 'demand'}
      >
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </Canvas>
    </div>
  )
})
