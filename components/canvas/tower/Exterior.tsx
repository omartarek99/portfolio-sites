import { useMemo, useRef, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group, Vector4, ShaderMaterial } from 'three'
import { building, elevation, height, towers } from '@/lib/building'
import { visits, nearVisit, type Visit } from '@/lib/visits'
import { state, useTour } from '@/lib/store'
import type { Config, Tower } from '@/lib/schemas'
import { Batch, Instances, ignore } from '../Batch'
import { night } from '../world/World'
import { slab } from './slab'

const vertex = `
varying vec3 point,face;
void main(){
 vec4 p=modelMatrix*vec4(position,1.);
 point=p.xyz;
 face=mat3(modelMatrix)*normal;
 gl_Position=projectionMatrix*viewMatrix*p;
}`

// The front bays are real gaps in the glass. Their bounds are also used by
// the room meshes and the camera, so there is no cut when crossing the glass.
const fragment = `
varying vec3 point,face;
uniform float dusk,front,base,storey;
uniform vec4 bays[BAY_COUNT];
float seed(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float edge(float x,float amount){
 float aa=min(.22,fwidth(x)*.6);
 return 1.-smoothstep(amount-aa,amount+aa+.001,abs(fract(x+.5)-.5));
}
void main(){
 if(point.z>front-.06){
   for(int i=0;i<BAY_COUNT;i++){
     vec4 b=bays[i];
     if(point.x>b.x&&point.x<b.y&&point.y>b.z&&point.y<b.w)discard;
   }
 }
 vec3 N=normalize(face),V=normalize(cameraPosition-point);
 float pane=abs(N.z)>.7?point.x:point.z;
 float row=(point.y-base)/storey;
 #ifdef PODIUM
   row=point.y<base ? point.y/base : 1.+(point.y-base)/storey;
   float column=pane/2.5;
 #else
   float column=pane/1.5;
 #endif
 vec2 cell=floor(vec2(column,row));
 float a=seed(cell+31.),b=seed(vec2(floor(column*.5),cell.y+25.));
 vec2 uv=fract(vec2(column,row));
 vec3 ray=reflect(-V,N);
 ray.x+=.022*(a-.5);
 float horizon=ray.y+.013*(b-.5);
 float sun=pow(max(0.,dot(ray,normalize(vec3(.74,.02,.67)))),9.);
 float rim=pow(clamp(1.-dot(N,V),0.,1.),2.);
 vec3 tinted=mix(vec3(.016,.048,.09),vec3(.035,.12,.21),clamp(point.y/149.,0.,1.));
 vec3 clouds=mix(vec3(.32,.26,.28),vec3(.038,.089,.165),smoothstep(-.05,.29,horizon));
 clouds+=sun*vec3(.97,.38,.126)*exp(-abs(horizon-.078)*6.8);
 clouds*=.58+.47*rim;
 float shore=seed(vec2(floor(atan(ray.z,ray.x)*50.),2.));
 clouds=mix(clouds,vec3(.021,.043,.069),1.-smoothstep(-.018+.077*shore,.025+.077*shore,horizon+.145));
 vec3 color=mix(tinted,clouds,.31+.37*rim+.13*a);
 color*=1.-.53*dusk;
 float occupied=smoothstep(.67-.20*dusk,.78-.20*dusk,b)*(.18+.82*a);
 #ifdef PODIUM
   occupied=.48+.49*b;
 #endif
 float strip=1.-smoothstep(.008,.026,abs(uv.y-.707+.053*(uv.x-.5)));
 float shutter=smoothstep(.5,.84,a)*step(.32+.42*b,uv.y);
 float jamb=edge(column*2.,.025);
 float glow=(.24+.7*strip+.34*shutter+.35*uv.y)*(.34+.66*smoothstep(.03,.32,uv.y));
 float shadow=step(uv.y,seed(floor(vec2(column*4.,row)))*.29);
 vec3 warmth=mix(vec3(1.45,.57,.145),vec3(.8,.83,.73),step(.86,a));
 color+=occupied*warmth*glow*(1.-.65*shadow)*(1.-.74*jamb);
 color*=.98+.07*seed(floor(vec2(column*8.,row*10.)));
 float band=smoothstep(.79,.82,uv.y);
 color=mix(color,vec3(.014,.039,.063)+sun*vec3(.088,.035,.013),band*.9);
 color+=vec3(.14,.18,.22)*edge(row+.161,.007);
 color=mix(color,vec3(.008,.019,.031),max(edge(row,.012),edge(column,.032))*.93);
 color+=vec3(.14,.18,.22)*edge(column-.038,.009)*(.17+rim+sun);
 if(abs(N.y)>.92)color=vec3(.035,.06,.075);
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`

function Facade({ config, openings }: { config?: Config; openings: Visit[] }) {
  const chapter = useTour((s) => s.chapter)
  const t = config ?? towers[0],
    base = elevation(t, building.podium.levels)
  const { width, depth } = config?.footprint ?? building.podium.footprint
  const H = config ? height(t) - base : base,
    y = config ? base : 0
  const r = config?.footprint.cornerRadius ?? 0.72
  const glass = useMemo(() => slab(width, depth, r, H), [width, depth, r, H])
  useEffect(() => () => glass.dispose(), [glass])
  const ref = useRef<ShaderMaterial>(null!)
  const uniforms = useMemo(
    () => ({
      bays: {
        value: openings.length
          ? openings.map((r) =>
              nearVisit(r, chapter) ? new Vector4(r.x - r.w, r.x + r.w, r.y, r.y + r.h) : new Vector4(),
            )
          : [new Vector4()],
      },
      dusk: { value: 0 },
      base: { value: t.groundFloorHeight },
      storey: { value: t.floorToFloor },
      front: { value: (config?.position[2] ?? 0) + depth * 0.5 },
    }),
    [openings, t, config, depth, chapter],
  )
  useFrame(() => {
    ref.current.uniforms.dusk.value = night()
  })
  return (
    <mesh geometry={glass} position-y={y} raycast={ignore}>
      <shaderMaterial
        ref={ref}
        key={(config?.id ?? 'base') + openings.length}
        uniforms={uniforms}
        defines={{ BAY_COUNT: Math.max(1, openings.length), ...(config ? {} : { PODIUM: 1 }) }}
        vertexShader={vertex}
        fragmentShader={fragment}
      />
    </mesh>
  )
}

const bronze = '#92704c',
  ink = '#142b42',
  chamfer = '#314660',
  sand = '#dcc9ad'
function trim(t: Config, openings: Visit[]) {
  const b = new Batch(),
    { width, depth, cornerRadius: r } = t.footprint
  const H = height(t),
    c = t.crown.height,
    start = elevation(t, building.podium.levels)
  for (let j = 0; j < 4; j++) {
    // On the tour's active tower the shader supplies the side and rear fins.
    // Physical fins there would be visible through the room's side windows.
    if (openings.length && j !== 0) continue
    b.at(0, 0, 0, (j * Math.PI) / 2)
    const z = (j % 2 ? width : depth) / 2,
      span = (j % 2 ? depth : width) / 2 - r
    for (let x = -span; x <= span + 0.01; x += 1.5) {
      const cuts =
        j === 0
          ? openings
              .filter((o) => Math.abs(x + t.position[0] - o.x) < o.w + 0.06)
              .sort((p, q) => p.y - q.y)
          : []
      let from = start
      const strip = (top: number) => {
        if (top > from) {
          b.box(ink, x, (top + from) / 2, z + 0.052, 0.083, top - from, 0.128)
          b.box(chamfer, x + 0.026, (top + from) / 2, z + 0.119, 0.022, top - from, 0.035)
        }
      }
      for (const o of cuts) {
        strip(o.y)
        from = o.y + o.h
      }
      strip(H)
      b.add('glow', '#fcac55', x, H + c * 0.47, z - 0.51, 0.27, c * 0.94, 0.31)
      b.box(bronze, x - 0.31, H + c * 0.47, z - 0.83, 0.385, c * 0.94, 0.46)
      b.add('glow', '#ffdb91', x, H + c * 0.91, z - 0.45, 0.31, c * 0.18, 0.27)
    }
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 16,
        x = span + Math.sin(a) * r,
        offset = z - r + Math.cos(a) * r
      b.box(ink, x, (H + start) / 2, offset, 0.125, H - start, 0.2, a)
      b.add('glow', '#ffbc69', x, H + c * 0.47, offset, 0.18, c * 0.94, 0.31, a)
      if (k === 0 || k === 4 || k === 7)
        b.add('glow', '#c18242', x, (H + start) / 2, offset, 0.103, H - start, 0.27, a)
    }
    for (let y = start; y < H; y += t.floorToFloor) {
      b.box('#253747', 0, y - 0.083, z + 0.02, span * 2, 0.137, 0.16)
    }
  }
  return b
}
function plinth(doors: Visit[]) {
  const b = new Batch(),
    { width, depth } = building.podium.footprint
  const h = elevation(towers[0], building.podium.levels)
  for (const y of [0.18, towers[0].groundFloorHeight - 0.3, h]) {
    const thickness = y === h ? 0.31 : 0.24
    b.box(sand, 0, y, 0, width + 1.6, thickness, depth + 1.46)
    b.add('glow', '#f7bd70', 0, y - thickness * 0.5 - 0.056, 0, width + 1.42, 0.105, depth + 1.43)
    b.box(ink, 0, y - 0.259, 0, width + 1.18, 0.1, depth + 1.12)
  }
  for (const side of [1, -1]) {
    for (let x = -width / 2; x <= width / 2; x += 2.5) {
      if (side > 0 && doors.some((o) => Math.abs(x - o.x) < o.w + 0.17)) continue
      b.box(bronze, x, h * 0.5, side * depth * 0.5, 0.195, h, 0.59)
      b.add('glow', '#f7bf78', x + 0.04, h * 0.5, side * (depth * 0.5 + 0.305), 0.05, h - 0.6, 0.045)
    }
    for (let z = -depth * 0.5; z <= depth * 0.5; z += 2.5)
      b.box(sand, (side * width) / 2, h / 2, z, 0.48, h, 0.18)
  }
  for (const t of towers) {
    b.at(t.position[0], 0, depth / 2)
    b.box(sand, 0, 0.14, 2.6, 13, 0.44, 6.6)
    for (let i = 0; i < 4; i++) b.box('#ac987d', 0, 0.3 - i * 0.09, 6 + i * 0.46, 13, 0.12, 0.58)
    b.box(ink, 0, 6.16, 2.72, 13, 0.31, 6.1)
    b.add('glow', '#ffc573', 0, 5.97, 2.72, 12.89, 0.077, 6.06)
    b.box(bronze, 0, 5.89, 2.55, 12.56, 0.099, 5.88)
    for (let x = -6; x <= 6; x += 0.6) b.add('glow', '#e3ab61', x, 5.824, 2.66, 0.025, 0.044, 5.18)
    for (const side of [-1, 1]) {
      b.box(sand, side * 5.65, 3.1, 5.11, 0.49, 5.9, 0.46)
      b.add('glow', '#ffc577', side * 5.65, 3.1, 5.36, 0.057, 5.78, 0.06)
    }
  }
  return b
}
function Block({ t, openings, guided }: { t: Config; openings: Visit[]; guided?: Tower }) {
  const ref = useRef<Group>(null!)
  const trimBatch = useMemo(() => trim(t, openings), [t, openings])
  const H = height(t),
    { width, depth, cornerRadius: r } = t.footprint,
    c = t.crown.height
  const crown = useMemo(() => slab(width - 2, depth - 2, r - 1, c * 0.9), [width, depth, r, c])
  const coping = useMemo(() => slab(width + 0.38, depth + 0.38, r, 0.34), [width, depth, r])
  useEffect(
    () => () => {
      crown.dispose()
      coping.dispose()
    },
    [crown, coping],
  )
  useFrame(({ camera }) => {
    // The exterior detailing is one-sided. Keep the neighbouring tower
    // visible from the windows of the current room.
    const p = camera.position
    const atPodium =
      p.y < elevation(t, building.podium.levels) && p.z < building.podium.footprint.depth / 2 + 2
    ref.current.visible =
      !guided ||
      state().departure !== null ||
      !(atPodium || (guided === t.id && p.z < t.position[2] + depth / 2 + 0.28))
  })
  return (
    <group ref={ref} position={t.position} rotation-y={t.rotationY}>
      <Facade config={t} openings={openings} />
      <mesh geometry={crown} position-y={H} raycast={ignore}>
        <meshStandardMaterial color={bronze} emissive="#c07129" emissiveIntensity={0.81} />
      </mesh>
      <mesh geometry={coping} position-y={H - 0.19} raycast={ignore}>
        <meshStandardMaterial color={bronze} />
      </mesh>
      <mesh geometry={coping} position-y={H + c * 0.938} raycast={ignore}>
        <meshBasicMaterial color="#ffeab3" />
      </mesh>
      <Instances batch={trimBatch} />
    </group>
  )
}
export default function Exterior({ guided }: { guided?: Tower }) {
  const ref = useRef<Group>(null!)
  const openings = useMemo(() => {
    const route = guided ? visits[guided] : []
    return {
      ground: route.filter((r) => r.podium),
      A: route.filter((r) => !r.podium && r.tower === 'A'),
      B: route.filter((r) => !r.podium && r.tower === 'B'),
    }
  }, [guided])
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
      </group>
      {towers.map((t) => (
        <Block t={t} key={t.id} openings={openings[t.id]} guided={guided} />
      ))}
    </>
  )
}
