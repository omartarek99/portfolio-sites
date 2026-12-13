import { useFrame, useThree } from '@react-three/fiber'
import { Anchor } from '../Anchor'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  Color,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshPhysicalMaterial,
  Shape,
} from 'three'
import {
  building,
  elevation,
  height,
  levelName,
  levels,
  roomTypes,
  towers,
  categories,
} from '@/lib/building'
import { goToFloor, patch, state, useTour } from '@/lib/store'
import type { Config, Level } from '@/lib/schemas'
import { Batch, ignore, Instances } from '../Batch'
import { night } from '../world/World'
import assets from '@/data/assets.json'
import { Model } from '../Model'

export function slab(w: number, d: number, r: number, h = 0.3) {
  const s = new Shape(),
    x = w / 2,
    z = d / 2
  s.moveTo(-x + r, -z)
  s.lineTo(x - r, -z)
  s.quadraticCurveTo(x, -z, x, -z + r)
  s.lineTo(x, z - r)
  s.quadraticCurveTo(x, z, x - r, z)
  s.lineTo(-x + r, z)
  s.quadraticCurveTo(-x, z, -x, z - r)
  s.lineTo(-x, -z + r)
  s.quadraticCurveTo(-x, -z, -x + r, -z)
  return new ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 5 }).rotateX(
    -Math.PI / 2,
  )
}
function trimming(t: Config) {
  const b = new Batch(),
    { width: w, depth: d, cornerRadius: r } = t.footprint,
    H = height(t),
    top = t.crown.height
  for (let i = 0; i < 4; i++) {
    const span = i % 2 ? d : w,
      z = (i % 2 ? w : d) / 2,
      a = (i * Math.PI) / 2
    b.at(0, 0, 0, a)
    for (let x = -span / 2 + r; x <= span / 2 - r + 0.001; x += 1.5) {
      b.box('#273b4f', x, H / 2, z, 0.124, H, 0.23)
      b.add('glow', '#f4ac51', x, H + top / 2, z - 0.7, 0.21, top, 0.38)
      b.box('#735634', x - 0.3, H + top / 2, z - 0.7, 0.35, top, 0.5)
    }
    for (let k = 0; k < 6; k++) {
      const angle = (k * Math.PI) / 12
      const x = span / 2 - r + Math.sin(angle) * r,
        y = z - r + Math.cos(angle) * r
      b.box('#304258', x, H / 2, y, 0.18, H, 0.22, angle)
      b.add('glow', '#ffb855', x, H + top / 2, y, 0.28, top, 0.34, angle)
      if (k === 3 || k === 0) b.add('glow', '#bb824b', x, H / 2, y, 0.24, H, 0.27, angle)
    }
  }
  return b
}
function Shell({ t }: { t: Config }) {
  const { width, depth, cornerRadius } = t.footprint
  const H = height(t)
  const geo = useMemo(() => slab(width, depth, cornerRadius, H), [width, depth, cornerRadius, H])
  const crown = useMemo(
    () => slab(width - 2, depth - 2, cornerRadius - 1, t.crown.height),
    [width, depth, cornerRadius, t],
  )
  const trim = useMemo(() => trimming(t), [t])
  const material = useMemo(() => {
    const mat = new MeshPhysicalMaterial({
      color: '#36617b',
      metalness: 0.1,
      roughness: 0.055,
      envMapIntensity: 1.5,
      clearcoat: 0.48,
    })
    const dusk = { value: 0 }
    mat.userData.time = dusk
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = dusk
      shader.vertexShader =
        'varying vec3 coord;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ncoord=position;',
        )
      shader.fragmentShader =
        'uniform float uTime;varying vec3 coord;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
     float floorY=(coord.y-${t.groundFloorHeight.toFixed(2)})/${t.floorToFloor.toFixed(3)};
     float win=(coord.x+coord.z)*.33;
     vec2 cell=vec2(floor(win),floor(floorY)+${t.id === 'A' ? '1.' : '52.'});
     float key=fract(sin(dot(cell,vec2(36.7,93.4)))*43758.54);
     float lit=step(.77-uTime*.34,key);
     float frame=step(.78,fract(floorY))+step(.95,fract(win*2.));
     float strip=step(.65,fract(floorY));
     vec3 tint=mix(vec3(.016,.049,.088),vec3(.064,.18,.27),coord.y/${H.toFixed(2)});
     float variation=fract(sin(dot(floor(vec2(win*4.,floorY*6.)),vec2(42.3,78.1)))*28629.24);
     vec3 light=vec3(1.,.44,.105)*lit*(.02+.47*key+.44*strip)*(.37+uTime)*(.4+variation*.65);
     light+=lit*vec3(.91,.58,.25)*step(.68,fract(floorY))*step(.31,variation);
     outgoingLight=mix(outgoingLight*(.54-uTime*.23)+tint*.61+light,vec3(.012,.024,.036),min(1.,frame)*.92);
     #include <opaque_fragment>
   `,
        )
    }
    return mat
  }, [t, H])
  useEffect(
    () => () => {
      geo.dispose()
      crown.dispose()
      material.dispose()
    },
    [geo, crown, material],
  )
  useFrame(() => {
    material.userData.time.value = night()
  })
  return (
    <>
      <mesh geometry={geo} raycast={ignore} material={material} />
      <mesh position-y={H} geometry={crown} raycast={ignore}>
        <meshStandardMaterial
          color="#937555"
          metalness={0.68}
          emissive="#9d5821"
          emissiveIntensity={1.4}
        />
      </mesh>
      <Instances batch={trim} />
    </>
  )
}
function podium() {
  const b = new Batch(),
    { width, depth } = building.podium.footprint
  const h = elevation(towers[0], building.podium.levels)
  b.box('#2c485c', 0, h / 2, 0, width, h, depth)
  for (const y of [0.2, h * 0.56, h]) {
    b.box('#cbbdaf', 0, y, 0, width + 1.4, 0.6, depth + 1.4)
    b.add('glow', '#ffba69', 0, y - 0.36, 0, width + 1, 0.13, depth + 1)
  }
  for (const i of [-1, 1]) {
    for (let x = -width / 2; x <= width / 2; x += 2.5) {
      b.box('#938370', x, h / 2, (i * depth) / 2, 0.33, h, 0.8)
      b.add('glow', '#e8a964', x, h * 0.45, i * (depth / 2 + 0.43), 0.055, h * 0.88, 0.052)
      b.add('glow', '#e79a4c', x + 0.6, h / 2, (i * depth) / 2, 0.09, h, 0.16)
      for (const y of [h * 0.23, h * 0.78]) {
        b.add(
          'glow',
          Math.sin(x * 23) > 0.35 ? '#af763e' : '#755a3e',
          x + 1.45,
          y,
          i * (depth / 2 + 0.02),
          1.5,
          3,
          0.05,
        )
      }
    }
    for (let z = -depth / 2; z <= depth / 2; z += 2.5)
      b.box('#cab997', (i * width) / 2, h / 2, z, 0.8, h, 0.29)
    b.box('#aa8960', 0, 5, i * (depth / 2 + 3), 23, 0.43, 6)
    b.add('glow', '#fec68a', 0, 4.74, i * (depth / 2 + 3), 22, 0.08, 6)
    for (const x of [-9, 9]) b.box('#b29b83', x, 2.5, i * (depth / 2 + 5), 0.4, 5, 0.4)
  }
  return b
}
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
  const base = useMemo(podium, [])
  const model = (assets as string[]).find((a) => a === '/models/exterior/twin-towers.glb')
  if (!xray && model) return <Model url={model} tower />
  return (
    <>
      {!xray && <Instances batch={base} />}
      {towers.map((t) => (
        <group key={t.id} position={t.position} rotation-y={t.rotationY}>
          {xray ? <Stack t={t} split={split} /> : <Shell t={t} />}
        </group>
      ))}
    </>
  )
}
