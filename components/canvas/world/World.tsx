import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  BackSide,
  Color,
  DataTexture,
  EquirectangularReflectionMapping,
  Group,
  LinearFilter,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  Vector3,
} from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { Water } from 'three/examples/jsm/objects/Water.js'
import { building } from '@/lib/building'
import { currentSpace, state, useTour } from '@/lib/store'
import { random } from '@/lib/procedural/rng'
import { Batch, Instances, ignore } from '../Batch'

export function night() {
  const s = state()
  if (s.layers.includes('night')) return 1
  return s.mode === 'cinematic' ? (currentSpace(s)?.level ?? 0) / 38 : 0.08
}
export function Lighting({ inside }: { inside: boolean }) {
  const { scene, invalidate } = useThree()
  const tier = useTour((s) => s.tier),
    dark = useTour(
      (s) =>
        s.layers.includes('night') || (s.mode === 'cinematic' && currentSpace(s)?.space === 'cafe-212'),
    )
  useEffect(() => {
    let stopped = false
    const hdr = new HDRLoader().load(
      '/hdri/' + (dark ? 'shanghai_bund' : 'venice_sunset') + (tier === 'high' ? '_2k' : '_1k') + '.hdr',
      (texture) => {
        if (stopped) {
          texture.dispose()
          return
        }
        texture.mapping = EquirectangularReflectionMapping
        scene.environment = texture
        invalidate()
      },
    )
    return () => {
      stopped = true
      scene.environment = null
      hdr.dispose()
    }
  }, [tier, dark, scene, invalidate])
  useFrame(() => {
    scene.environmentIntensity = state().mode === 'cinematic' ? 0.47 : inside ? 0.85 : 0.5
  })
  return (
    <>
      <directionalLight
        color={dark ? '#abc9ff' : '#ffe3c0'}
        position={[26, 48, 35]}
        intensity={inside ? 1.95 : dark ? 0.65 : 1.35}
        castShadow={tier === 'high'}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={28}
        shadow-camera-bottom={-28}
        shadow-camera-far={145}
      />
      <hemisphereLight args={['#dfebff', '#d2a174', inside ? (dark ? 0.56 : 1.25) : 0.68]} />
    </>
  )
}
const vertex = `varying vec3 wp;
void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`
const noise = `
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
}`
const sky = `varying vec3 wp;uniform float dusk;
${noise}
void main(){
 vec3 d=normalize(wp-cameraPosition);
 float h=max(0.,d.y);
 float glow=pow(max(0.,dot(d,normalize(vec3(.55,.055,-1.)))),6.);
 vec3 low=mix(vec3(.78,.32,.23),vec3(1.7,.75,.27),glow);
 vec3 col=mix(low,vec3(.19,.20,.38),smoothstep(-.03,.29,h));
 col=mix(col,vec3(.014,.046,.135),smoothstep(.18,.65,h));
 vec2 p=d.xz/(.065+h)*2.;
 float cloud=noise(p*2.)*.5+noise(p*6.)*.29+noise(p*14.)*.14+noise(p*25.)*.07;
 col+=smoothstep(.52,.8,cloud)*(.26+glow*.3)*vec3(1.,.56,.42)*smoothstep(0.,.16,h);
 col=mix(col,mix(vec3(.04,.077,.163),vec3(.002,.008,.037),smoothstep(0.,.38,h)),dusk);
 col+=dusk*step(.9987,hash(floor(d.xy*730.)))*smoothstep(.1,.3,h)*.45;
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
const sea = `varying vec3 wp; uniform float dusk;uniform float time;
${noise}
void main(){
 vec3 d=normalize(wp-cameraPosition);
 vec2 q=wp.xz;
 float n=noise(q*vec2(.23,.87)+time)+.5*noise(q*vec2(.07,.3)-time*.3);
 float line=abs(d.y);
 float horizon=1.-smoothstep(.0,.42,line);
 vec2 ray=normalize(d.xz);
 float band=pow(max(0.,dot(ray,normalize(vec2(.55,-1.)))),36.);
 float reflection=noise(ray*vec2(36.,32.)+.13*n);
 vec3 color=mix(vec3(.012,.064,.102),vec3(.276,.259,.318),horizon);
 color*= (.88+.20*n)*(1.-dusk*.56);
 color+=vec3(1.,.58,.235)*band*(.14+.47*horizon)*smoothstep(.35,1.27,n);
 color+=vec3(.84,.55,.24)*smoothstep(.66,.88,reflection)*smoothstep(.29,1.23,n)*(.17+dusk*.25);
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
function Reflection() {
  const water = useMemo(() => {
    const data = new Uint8Array(128 * 128 * 4),
      rng = random('wave')
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 112 + rng() * 30
      data[i + 1] = 100 + rng() * 55
      data[i + 2] = 245
      data[i + 3] = 255
    }
    const map = new DataTexture(data, 128, 128)
    map.wrapS = map.wrapT = RepeatWrapping
    map.magFilter = map.minFilter = LinearFilter
    map.needsUpdate = true
    const sea = new Water(new PlaneGeometry(4000, 4000), {
      waterNormals: map,
      textureWidth: 896,
      textureHeight: 512,
      distortionScale: 8,
      waterColor: 0x15446c,
      sunColor: 0xfcc89a,
      sunDirection: new Vector3(0.55, 0.13, -1).normalize(),
    })
    sea.material.uniforms.size.value = 1.1
    return sea
  }, [])
  useEffect(
    () => () => {
      water.geometry.dispose()
      water.material.uniforms.normalSampler.value.dispose()
      water.material.uniforms.mirrorSampler.value.renderTarget?.dispose()
      water.material.dispose()
    },
    [water],
  )
  useFrame(({ clock }) => {
    if (!state().reduced) water.material.uniforms.time.value = clock.elapsedTime * 0.17
  })
  return <primitive object={water} rotation-x={-Math.PI / 2} position-y={-1.55} raycast={ignore} />
}
function harbour() {
  const batch = new Batch(),
    boat = new Batch(),
    city = new Batch(),
    rng = random('coast')
  const { width, depth } = building.podium.footprint
  batch.box('#807971', 0, -1, 0, width + 38, 1.9, depth + 33)
  for (let i = -1; i <= 1; i += 2) {
    batch.box('#ada7a0', 0, -0.32, (i * (depth + 33)) / 2, width + 38, 0.44, 0.6)
    batch.add('glow', '#ffb95a', 0, -0.53, (i * (depth + 33)) / 2, width + 38, 0.09, 0.7)
  }
  for (let i = -6; i <= 6; i++) {
    for (const z of [34, -34]) {
      const x = i * 11
      batch.add('round', '#c4b49a', x, 0.16, z, 2.3, 0.46, 2.3)
      batch.add('round', '#4d4138', x, 3, z, 0.29, 5.6, 0.29)
      batch.add('glow', '#ffbf66', x + 4.4, 3.7, z + 1, 0.29, 0.66, 0.29)
      batch.box('#302f32', x + 4.4, 1.8, z + 1, 0.1, 3.6, 0.1)
      for (let k = 0; k < 10; k++) {
        const a = k * 2.399
        batch.add(
          'cone',
          k % 2 ? '#1d4233' : '#396045',
          x + Math.sin(a) * 1.2,
          5.65 + rng() * 0.68,
          z + Math.cos(a) * 1.2,
          1.11,
          3.55,
          0.35,
          [1.28 + rng() * 0.84, a, 0],
        )
      }
    }
  }
  for (let j = 0; j < 122; j++) {
    const theta = (j / 122) * 6.283,
      r = 451 + rng() * 109,
      h = 17 + Math.pow(rng(), 2) * 138,
      w = 11 + rng() * 16
    city.at(Math.sin(theta) * r, -2, Math.cos(theta) * r, theta)
    city.box('#324057', 0, 1.3, 0, 130, 4.2, 168)
    city.box('#3c5370', -w * 0.98, h * 0.23, 27, 22, h * 0.46, 22)
    city.add('glow', '#eda159', 0, 3.76, -81, 38, 0.5, 0.28)
    for (const side of [-1, 1]) {
      city.box('#9ca6b3', side * w * 0.43, h * 0.5, -w * 0.5, w * 0.034, h, 0.65)
      if (j % 3 === 0)
        city.add('glow', '#f8ad69', side * w * 0.44, h * 0.48, -w * 0.53, 0.4, h * 0.94, 0.3)
    }
    city.box('#444f60', w, 3, -9, 34, 9, 26)
    city.add('glow', '#db9851', 0, 2.9, -37, 45, 0.32, 0.13)
    city.box(['#394967', '#4b546e', '#475774', '#283856'][j % 4], 0, h / 2, 0, w, h, w)
    city.box('#464e64', 0, h + 1, 0, w * 0.72, 2, w * 0.76)
    for (let k = 0; k < Math.floor(h / 5); k++)
      if (rng() > 0.36) {
        const span = w * (0.25 + rng() * 0.5)
        city.add('glow', '#d38843', (w - span) * (rng() - 0.5), k * 5, -w / 2 - 0.15, span, 1.1, 0.45)
      }
  }
  for (let i = 0; i < 8; i++) {
    boat.at((i - 3.6) * 29, 0, i % 2 ? 58 : -64, 0.2 + rng() * 0.5, 0.51 + rng() * 0.45)
    boat.box('#b7c3d0', 0, -0.95, 0, 18, 1.8, 5.9)
    boat.box('#f4ebdc', -0.65, 0.25, 0, 14, 1.2, 5)
    boat.box('#102634', -0.8, 1.32, 0, 9, 1.04, 4.5)
    boat.box('#f6eadb', -0.8, 1.93, 0, 10.2, 0.25, 4.8)
    boat.box('#faf6ee', -2, 2.42, 0, 4, 0.8, 3)
    boat.add('glow', '#ffce84', 1, 0.28, 0, 8, 0.24, 5.04)
    boat.box('#acb7b7', -2, 4.4, 0, 0.13, 3, 0.13)
    boat.add('glow', '#ffe9ac', -2, 6, 0, 0.21, 0.18, 0.21)
  }
  return { batch, boat, city }
}
export default function World() {
  const ships = useRef<Group>(null!)
  const tier = useTour((s) => s.tier)
  const walking = useTour((s) => s.mode === 'cinematic')
  const { boat, batch, city } = useMemo(harbour, [])
  const uniforms = useMemo(() => ({ dusk: { value: 0 }, time: { value: 0 } }), [])
  const skyMat = useRef<ShaderMaterial>(null),
    waterMat = useRef<ShaderMaterial>(null)
  const haze = useMemo(() => [new Color('#ebad94'), new Color('#35476b')], [])
  useFrame(({ clock, scene }) => {
    uniforms.dusk.value = night()
    if (skyMat.current) skyMat.current.uniforms.dusk.value = night()
    if (waterMat.current) {
      waterMat.current.uniforms.dusk.value = night()
      waterMat.current.uniforms.time.value = uniforms.time.value
    }
    scene.fog?.color.copy(haze[0]).lerp(haze[1], night())
    if (!state().reduced) {
      uniforms.time.value = clock.elapsedTime * 0.42
      ships.current.position.y = Math.sin(clock.elapsedTime * 0.86) * 0.09
    }
  })
  return (
    <>
      <fogExp2 attach="fog" args={['#e9a579', 0.00205]} />
      <mesh raycast={ignore}>
        <sphereGeometry args={[1900, 48, 24]} />
        <shaderMaterial
          ref={skyMat}
          side={BackSide}
          uniforms={uniforms}
          vertexShader={vertex}
          fragmentShader={sky}
          depthWrite={false}
        />
      </mesh>
      {tier === 'high' && !walking ? (
        <Reflection />
      ) : (
        <mesh rotation-x={-Math.PI / 2} position-y={-1.56} raycast={ignore}>
          <planeGeometry args={[3500, 3500]} />
          <shaderMaterial
            ref={waterMat}
            uniforms={uniforms}
            vertexShader={vertex}
            fragmentShader={sea}
          />
        </mesh>
      )}
      <Instances batch={batch} />
      <Instances batch={city} />
      <group ref={ships}>
        <Instances batch={boat} />
      </group>
    </>
  )
}
