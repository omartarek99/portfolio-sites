import { useFrame, useThree } from '@react-three/fiber'
import { Anchor } from '../Anchor'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Color, Group, InstancedMesh, Matrix4 } from 'three'
import { elevation, height, levelName, levels, roomTypes, towers, categories } from '@/lib/building'
import { goToFloor, patch, state, useTour } from '@/lib/store'
import type { Config, Level } from '@/lib/schemas'
import { ignore } from '../Batch'
import { slab } from './slab'
import Exterior from './Exterior'
export { slab } from './slab'
import assets from '@/data/assets.json'
import { Model } from '../Model'

function label(f: Level) {
  return f.tenantId ? f.label.en.split(' ·')[0] : levelName(f.level)
}
function Stack({ t, split }: { t: Config; split: boolean }) {
  const current = useTour((s) => s.tower),
    hover = useTour((s) => s.hover),
    lang = useTour((s) => s.lang),
    reduced = useTour((s) => s.reduced)
  const active = current === t.id
  const all = levels[t.id].filter((f) => f.level >= 0)
  const { width, depth, cornerRadius } = t.footprint
  const geo = useMemo(() => slab(width, depth, cornerRadius, 0.36), [width, depth, cornerRadius])
  const base = useRef<InstancedMesh>(null!),
    hits = useRef<InstancedMesh>(null!),
    group = useRef<Group>(null!)
  const { invalidate } = useThree()
  useEffect(() => () => geo.dispose(), [geo])
  useLayoutEffect(() => {
    all.forEach((f, i) => {
      const y = elevation(t, i),
        k = 1 - (t.taper * i) / t.aboveGroundFloors
      const color =
        categories.find((c) => c.category === f.category)?.color ?? roomTypes['office-standard'].color
      base.current.setMatrixAt(i, new Matrix4().makeScale(k, 1, k).setPosition(0, y, 0))
      base.current.setColorAt(
        i,
        new Color(hover === f.id ? '#fff4c1' : color).multiplyScalar(
          hover === f.id ? 2.6 : f.tenantId ? 1.7 : 1,
        ),
      )
      hits.current.setMatrixAt(
        i,
        new Matrix4().makeScale(width * k, t.floorToFloor, depth * k).setPosition(0, y, 0),
      )
    })
    base.current.instanceMatrix.needsUpdate = hits.current.instanceMatrix.needsUpdate = true
    if (base.current.instanceColor) base.current.instanceColor.needsUpdate = true
    invalidate()
  }, [t, all, depth, width, hover, invalidate])
  const factor = split && active ? 2.5 : 1
  useFrame((_, dt) => {
    const g = group.current
    const target = factor
    g.scale.y = reduced ? factor : g.scale.y + (target - g.scale.y) * (1 - Math.exp(-dt * 8))
  })
  const left = t.id === 'A'
  return (
    <group ref={group}>
      <instancedMesh
        ref={base}
        args={[geo, undefined, all.length]}
        frustumCulled={false}
        raycast={ignore}
      >
        <shaderMaterial
          transparent
          depthWrite={false}
          side={2}
          uniforms={{ alpha: { value: active ? 1 : split ? 0.3 : 0.67 } }}
          vertexShader={`varying vec3 pigment; varying vec3 local;varying float rim;
 void main(){
    local=position; pigment=instanceColor;
    rim=1.-abs(normal.y);
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }`}
          fragmentShader={`varying vec3 pigment; varying vec3 local;varying float rim;uniform float alpha;
 void main(){
   vec2 q=abs(local.xz);
   vec2 g=abs(fract(q/3.)-.5);
   float grid=1.-smoothstep(.009,.038,min(g.x,g.y));
   float boundary=1.-smoothstep(.08,.25,abs(max(q.x,q.y)-9.));
   vec3 tint=mix(vec3(.055,.12,.205),pigment,alpha*.7);
   vec3 fill=tint*(.27+.09*grid+.47*boundary)+vec3(.015,.024,.037);
   gl_FragColor=vec4(mix(fill,tint*1.85+.12,rim),alpha*mix(.48,.99,rim));
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }`}
        />
      </instancedMesh>
      {[-1, 1].flatMap((x) =>
        [-1, 1].map((z) => (
          <mesh
            key={x + ',' + z}
            raycast={ignore}
            position={[x * width * 0.38, height(t) / 2, z * depth * 0.46]}
          >
            <boxGeometry args={[0.17, height(t), 0.17]} />
            <meshBasicMaterial color="#a5c4d6" transparent opacity={active ? 0.54 : 0.24} />
          </mesh>
        )),
      )}
      <mesh raycast={ignore} position-y={height(t) / 2}>
        <boxGeometry args={[width * 0.38, height(t), depth * 0.38]} />
        <meshStandardMaterial color="#344e6e" opacity={active ? 0.74 : 0.35} transparent />
      </mesh>
      <instancedMesh
        ref={hits}
        args={[undefined, undefined, all.length]}
        frustumCulled={false}
        onPointerMove={(e) => {
          e.stopPropagation()
          const f = all[e.instanceId ?? 0]
          if (state().hover !== f.id) patch({ hover: f.id })
        }}
        onPointerOut={() => patch({ hover: null })}
        onClick={(e) => {
          e.stopPropagation()
          if (e.delta < 6) void goToFloor(t.id, e.instanceId ?? 0)
        }}
      >
        <boxGeometry />
        <meshBasicMaterial visible={false} />
      </instancedMesh>
      {all
        .filter(
          (f) =>
            f.id === hover ||
            (active &&
              (f.tenantId || f.level === 0 || f.level === t.aboveGroundFloors || f.level === 6)),
        )
        .map((f) => (
          <Anchor
            key={f.id}
            position={[left ? -width * 0.45 : width * 0.45, elevation(t, f.level), depth * 0.45]}
            zIndexRange={[5, 2]}
            style={{ pointerEvents: 'none' }}
          >
            <button
              className={
                'towerLabel ' +
                (left ? 'left ' : '') +
                (f.id === hover ? 'over' : '') +
                (f.level === 11 ? ' secondary' : '')
              }
              onClick={() => goToFloor(t.id, f.level)}
              dir="ltr"
              title={f.id + ' ' + f.label[lang]}
            >
              {levelName(f.level)}
              {((f.tenantId && f.level !== 11) || hover === f.id) && (
                <span>
                  {lang === 'ar' ? f.label.ar : label(f) === levelName(f.level) ? f.label.en : label(f)}
                </span>
              )}
            </button>
          </Anchor>
        ))}
    </group>
  )
}
export default function TwinTowers({ xray, split }: { xray: boolean; split: boolean }) {
  const model = (assets as string[]).find((a) => a === '/models/exterior/twin-towers.glb')
  if (!xray) return model ? <Model url={model} tower /> : <Exterior />
  return (
    <>
      {towers.map((t) => (
        <group key={t.id} position={t.position} rotation-y={t.rotationY}>
          <Stack t={t} split={split} />
        </group>
      ))}
    </>
  )
}
