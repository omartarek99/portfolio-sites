import { useLoader, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  CanvasTexture,
  RepeatWrapping,
  ShaderMaterial,
  Vector4,
  type BufferGeometry,
  type Plane,
} from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { towers, building } from '@/lib/building'
import { nearVisit, type Visit } from '@/lib/visits'
import { useTour } from '@/lib/store'
import type { Config } from '@/lib/schemas'
import { ignore } from '../Batch'
import { night } from '../world/World'
import { slab } from './slab'
import { envelope } from './terraces'

// One tile of interlocking eight-point rosettes. Mipmaps preserve the fine
// outlines at a distance without thousands of separate screen meshes.
function fretwork() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.strokeStyle = 'white'
  g.lineJoin = 'round'
  function rosette(x: number, y: number, r: number) {
    g.beginPath()
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8,
        d = k % 2 ? r * 0.5858 : r
      const xx = x + d * Math.cos(a),
        yy = y + d * Math.sin(a)
      if (k === 0) g.moveTo(xx, yy)
      else g.lineTo(xx, yy)
    }
    g.closePath()
    g.lineWidth = 7
    g.stroke()
    g.save()
    g.translate(x, y)
    g.lineWidth = 3.7
    for (let j = 0; j < 2; j++) {
      g.strokeRect(-r * 0.39, -r * 0.39, r * 0.78, r * 0.78)
      g.rotate(Math.PI / 4)
    }
    g.restore()
  }
  rosette(128, 128, 127)
  for (const x of [0, 256]) for (const y of [0, 256]) rosette(x, y, 92)
  const map = new CanvasTexture(c)
  map.wrapS = map.wrapT = RepeatWrapping
  map.anisotropy = 4
  return map
}

const vertex = `
#include <clipping_planes_pars_vertex>
varying vec3 point,face;
void main(){
 vec4 p=modelMatrix*vec4(position,1.);
 point=p.xyz;
 face=mat3(modelMatrix)*normal;
 vec4 mvPosition=viewMatrix*p;
 gl_Position=projectionMatrix*mvPosition;
 #include <clipping_planes_vertex>
}`

const fragment = `
#include <clipping_planes_pars_fragment>
varying vec3 point,face;
uniform float dusk,front,base,storey,origin;
uniform vec4 bays[BAY_COUNT];
uniform sampler2D skyMap,screenMap;
float seed(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float edge(float x,float width){
 float aa=min(.25,fwidth(x)*.55)+.001;
 return 1.-smoothstep(width-aa,width+aa,abs(fract(x+.5)-.5));
}
void main(){
 #include <clipping_planes_fragment>
 // These world-space apertures are shared with the camera and interior.
 if(point.z>front-.04)for(int i=0;i<BAY_COUNT;i++){
    vec4 b=bays[i];
    if(point.x>b.x&&point.x<b.y&&point.y>b.z&&point.y<b.w)discard;
 }
 vec3 n=normalize(face),view=normalize(cameraPosition-point);
 vec3 tangent=vec3(n.z,0.,-n.x);
 float s=abs(n.z)>.7?point.x-origin:point.z;
 float row=(point.y-base)/storey;
 #ifdef PODIUM
   row=point.y<base?point.y/base:1.+row;
   float column=s/2.5;
 #else
   float column=s/1.56;
 #endif
 vec2 cell=floor(vec2(column,row));
 float a=seed(cell+31.+origin), b=seed(vec2(floor(column*.5),cell.y+25.));
 vec2 uv=fract(vec2(column,row));
 float sideLight=clamp(.57+dot(n,vec3(.68,.17,.59))*.78,.17,1.28);
 vec3 ray=reflect(-view,n);
 ray.y+=.011*(b-.5);
 float fres=pow(1.-abs(dot(n,view)),3.);
 vec2 reflection=vec2(fract(.55+atan(ray.x,-ray.z)*.15915+.007*(a-.5)),.53+asin(clamp(abs(ray.y),0.,1.))*.29);
 vec3 env=texture2D(skyMap,reflection).rgb;
 env=min(vec3(1.6),env*.6)*vec3(.29,.33,.38);
 float town=seed(vec2(floor(atan(ray.z,ray.x)*39.),2.));
 env=mix(vec3(.062,.084,.108)*(.65+.46*town),env,smoothstep(.0,.02,ray.y+.19-town*.14));
 // Recessed ceilings, desks and curtains behind reflective panes. The
 // view vector shifts these separately from the fixed outer fins.
 vec2 parallax=vec2(-dot(view,tangent),-view.y)/max(.24,dot(view,n));
 vec2 roomUV=vec2(fract(column*.33),uv.y)+parallax*vec2(.51,.43);
 float ceiling=smoothstep(.68,.7,roomUV.y);
 float shelf=step(roomUV.y, .21+.065*seed(floor(vec2(column*2.,row))));
 float strip=1.-smoothstep(.008,.026,abs(roomUV.y-.74));
 float blind=step(.47,b)*step(.27+.29*a,uv.y)*(1.-edge(uv.y*14.,.091));
 float lamps=step(.67-.18*dusk,b);
 #ifdef PODIUM
   lamps=.68+.23*b;
 #endif
 vec3 inside=vec3(.016,.023,.033)+(.18+.68*a)*(.32+.68*lamps)*vec3(.156,.094,.051);
 inside*=1.-ceiling*.61-.42*shelf;
 inside+=vec3(.98,.51,.18)*lamps*(.34*strip+.17*blind+.06)*(1.-.56*shelf);
 vec3 color=mix(inside,env,.29+.4*fres+.18*a)*(.82+.2*sideLight);
 float sun=pow(max(0.,dot(ray,normalize(vec3(.58,.09,.81)))),36.);
 color+=vec3(1.,.68,.39)*sun*(.22+.39*a)*exp(-abs(ray.y-.08)*4.);
 color*=1.-dusk*.7;
 color+=vec3(1.12,.54,.21)*lamps*dusk*(.16+.24*strip+.29*blind+.22*uv.y);
 float upright=edge(column,.034), reveal=edge(column-.034,.011);
 color=mix(color,vec3(.031,.032,.036),upright);
 color+=vec3(.32,.25,.195)*reveal*sideLight*.7;
 #ifndef PODIUM
   float bay=(s+13.2)/3.3;
   float panel=1.-step(.5,fract((floor(bay)+floor((row)/4.)*2.+step(0.,origin)*2.)/6.));
   panel*=1.-smoothstep(12.98,13.23,abs(s));
   vec2 uvScreen=vec2(s,point.y)/.78;
   float cut=texture2D(screenMap,uvScreen).a;
   float shade=texture2D(screenMap,uvScreen+vec2(.063,.084)).a;
   float surround=max(edge(bay,.017),edge(uv.y+.13,.016));
   float shadow=1.-.52*smoothstep(.52,.84,uv.y);
   vec3 finish=vec3(.93,.897,.84)*(.48+.52*sideLight)*(1.-dusk*.72);
   color=mix(color*(1.-panel*(.32+.51*shade)),finish,panel*max(cut,surround));
   color*=shadow*(.6+.4*smoothstep(.04,.17,uv.y));
 #else
   color*=.81+.19*smoothstep(.08,.24,uv.y);
   color=mix(color,vec3(.072,.062,.054),edge(uv.y*2.,.012));
 #endif
 if(abs(n.y)>.9)color=vec3(.056,.061,.065);
 gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`

export function Facade({
  config,
  openings,
  shell,
  planes,
}: {
  config?: Config
  openings: Visit[]
  shell?: BufferGeometry
  planes?: Plane[]
}) {
  const chapter = useTour((s) => s.chapter)
  const t = config ?? towers[0]
  const { width, depth } = config?.footprint ?? building.podium.footprint
  const geometry = useMemo(
    () => shell ?? slab(width, depth, 1.4, t.groundFloorHeight + t.floorToFloor),
    [shell, width, depth, t],
  )
  const skyMap = useLoader(HDRLoader, '/hdri/wasteland_clouds_2k.hdr')
  const pattern = useMemo(fretwork, [])
  const ref = useRef<ShaderMaterial>(null!)
  useEffect(
    () => () => {
      pattern.dispose()
      if (!shell) geometry.dispose()
    },
    [pattern, geometry, shell],
  )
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
      origin: { value: config ? envelope(config).x : 0 },
      skyMap: { value: skyMap },
      screenMap: { value: pattern },
    }),
    [chapter, openings, t, config, depth, skyMap, pattern],
  )
  useFrame(() => {
    ref.current.uniforms.dusk.value = night()
  })
  return (
    <mesh geometry={geometry} raycast={ignore}>
      <shaderMaterial
        ref={ref}
        clipping={!!planes}
        clippingPlanes={planes ?? null}
        key={(config?.id ?? 'base') + openings.length}
        uniforms={uniforms}
        defines={{ BAY_COUNT: Math.max(1, openings.length), ...(config ? {} : { PODIUM: 1 }) }}
        vertexShader={vertex}
        fragmentShader={fragment}
      />
    </mesh>
  )
}
