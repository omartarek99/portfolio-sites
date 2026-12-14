import { useMemo } from 'react'
import type { Texture } from 'three'
import { ignore } from '../Batch'
import type { Visit } from '@/lib/visits'
import type { fitOut } from './fitOut'

// Project the fitted furniture onto the sunlit part of the floor. This
// mask is baked once per room, with no shadow pass on a moving camera.
export function sunlight(c: CanvasRenderingContext2D, fit: ReturnType<typeof fitOut>) {
  const [w, h, d] = fit.dimensions
  const layer = document.createElement('canvas')
  layer.width = c.canvas.width
  layer.height = c.canvas.height
  const g = layer.getContext('2d')!
  g.setTransform(c.getTransform())
  const pitch = (2 * d) / Math.round((2 * d) / 1.84)
  const reach = (h - 0.14) / 0.73
  g.save()
  g.transform(1, -0.56, 0, 1, 0, w * 0.56)
  const light = g.createLinearGradient(w - reach, 0, w, 0)
  light.addColorStop(0, '#ffedd100')
  light.addColorStop(0.06, '#ffe2a879')
  light.addColorStop(0.72, '#fff3d9b8')
  light.addColorStop(1, '#f4fbff90')
  g.fillStyle = light
  for (let z = -d; z < d - 0.01; z += pitch)
    g.fillRect(w - reach, z + 0.066, reach - 0.22, pitch - 0.132)
  g.restore()
  g.globalCompositeOperation = 'destination-out'
  g.fillStyle = '#000e'
  for (const [shape, items] of fit.batch.groups) {
    if (shape === 'glow' || shape === 'bulb' || shape === 'brass') continue
    for (const { matrix } of items) {
      const m = matrix.elements
      if (m[13] > h - 0.24 || m[12] < w - reach - 0.7 || m[12] >= w - 0.1) continue
      // Project each oriented edge along the same sun vector as Finishes.
      const x = m[12] - m[13] / 0.73,
        z = m[14] + (m[13] * 0.56) / 0.73
      g.save()
      g.transform(
        m[0] - m[1] / 0.73,
        m[2] + (m[1] * 0.56) / 0.73,
        m[8] - m[9] / 0.73,
        m[10] + (m[9] * 0.56) / 0.73,
        x,
        z,
      )
      const radius = Math.hypot(m[4], m[5], m[6]) * 0.5
      if (shape === 'round' || shape === 'leaf') {
        g.beginPath()
        g.arc(0, 0, 0.5, 0, Math.PI * 2)
        g.fill()
      } else g.fillRect(-0.5, -0.5, 1, 1)
      g.restore()
      if (radius < 0.035) continue
      const dx = (m[4] - m[5] / 0.73) * 0.5,
        dz = (m[6] + (m[5] * 0.56) / 0.73) * 0.5
      for (const k of [0, 8]) {
        const a = (m[k] - m[k + 1] / 0.73) * 0.5,
          b = (m[k + 2] + (m[k + 1] * 0.56) / 0.73) * 0.5
        g.beginPath()
        g.moveTo(x - dx - a, z - dz - b)
        g.lineTo(x - dx + a, z - dz + b)
        g.lineTo(x + dx + a, z + dz + b)
        g.lineTo(x + dx - a, z + dz - b)
        g.fill()
      }
    }
  }
  c.save()
  c.resetTransform()
  c.filter = 'blur(1.6px)'
  c.drawImage(layer, 0, 0)
  c.restore()
}

const vertex = `
varying vec2 st;
varying vec3 eye;
void main(){
  st=uv;
  vec4 world=modelMatrix*vec4(position,1.);
  eye=cameraPosition-world.xyz;
  gl_Position=projectionMatrix*viewMatrix*world;
}`
const fragment = `
uniform sampler2D finish;
uniform vec3 sizeM;
uniform float day;
varying vec2 st;
varying vec3 eye;
void main(){
  vec3 base=texture2D(finish,st).rgb;
  vec2 p=(vec2(st.x,1.-st.y)*2.-1.)*sizeM.xz;
  vec3 ray=normalize(vec3(-eye.x,eye.y,-eye.z));
  float edge=min(sizeM.x-abs(p.x),sizeM.z-abs(p.y));
  base*=.66+.34*smoothstep(.0,.32,edge);
  #ifndef CARPET
    // Trace the mirror ray to the window and ceiling planes. Broaden
    // their highlights to simulate honed stone rather than a mirror.
    float t=(sizeM.x-p.x)/max(.001,ray.x);
    vec2 pane=vec2(ray.y*t,p.y+ray.z*t);
    float pitch=2.*sizeM.z/floor(2.*sizeM.z/1.84+.5);
    float mullion=abs(fract((pane.y+sizeM.z)/pitch+.5)-.5);
    float glass=smoothstep(.02,.25,ray.x)*smoothstep(.01,.43,pane.x)
      *(1.-smoothstep(sizeM.y-.4,sizeM.y+.32,pane.x))
      *(1.-smoothstep(sizeM.z-.45,sizeM.z,abs(pane.y)));
    vec2 ceiling=p+ray.xz*sizeM.y/max(ray.y,.01);
    float strip=abs(abs(ceiling.x)-sizeM.x+.32);
    float cove=exp(-strip*3.6)*(1.-smoothstep(sizeM.z-.3,sizeM.z+.3,abs(ceiling.y)));
    float fresnel=.052+.28*pow(1.-clamp(ray.y,0.,1.),3.);
    vec3 sky=vec3(.61,.82,1.)*glass*(.42+.58*smoothstep(.005,.123,mullion))*day;
    vec3 glow=vec3(1.,.63,.28)*cove;
    base+=(sky+glow)*fresnel*smoothstep(.02,.32,base.g);
  #else
    float threads=sin(p.x*183.)*sin(p.y*209.);
    base*=1.+.09*threads*(1.-smoothstep(.005,.019,fwidth(p.x)+fwidth(p.y)));
  #endif
  gl_FragColor=vec4(base,1.);
  #include <colorspace_fragment>
}`

export function FloorFinish({
  room,
  map,
  dark,
  carpet,
}: {
  room: Visit
  map: Texture
  dark: boolean
  carpet: boolean
}) {
  const { w, h, d } = room
  const uniforms = useMemo(
    () => ({ finish: { value: map }, sizeM: { value: [w, h, d] }, day: { value: dark ? 0 : 1 } }),
    [w, h, d, map, dark],
  )
  return (
    <mesh rotation-x={-Math.PI / 2} raycast={ignore}>
      <planeGeometry args={[2 * w, 2 * d]} />
      <shaderMaterial
        defines={carpet ? { CARPET: 1 } : {}}
        uniforms={uniforms}
        vertexShader={vertex}
        fragmentShader={fragment}
        toneMapped={false}
      />
    </mesh>
  )
}
