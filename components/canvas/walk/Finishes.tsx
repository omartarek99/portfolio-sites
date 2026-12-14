import { useEffect, useLayoutEffect, useRef, useMemo } from 'react'
import { InstancedMesh } from 'three'
import { useTour } from '@/lib/store'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Batch, ignore, type Shape } from '../Batch'

const vertex = `
varying vec3 pos, norm, paint, localEye;
varying vec3 modelPoint;
void main(){
  mat4 transform = modelMatrix*instanceMatrix;
  modelPoint=position;
  vec3 shaped=position;
  #ifdef LEAF
    // Greenery and ceramic vessels share a sphere batch.
    if(instanceColor.g>instanceColor.r){
      shaped.x*=1.-1.42*position.y*position.y-.38*position.y;
      shaped.z=position.z*.28+abs(position.x)*.58+position.y*position.y*1.06;
    }
  #endif
  vec4 p = transform * vec4(shaped,1.);
  mat3 basis = mat3(transform);
  norm = normalize(basis * (normal / vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]))));
  paint = instanceColor;
  pos = p.xyz-modelMatrix[3].xyz;
  localEye=cameraPosition-modelMatrix[3].xyz;
  gl_Position = projectionMatrix * viewMatrix * p;
}`

// Compact interior lighting pass. Room coordinates keep the grain continuous
// over neighbouring slabs. The window wall and the cove are the light sources.
const fragment = `
varying vec3 pos, norm, paint, localEye;
varying vec3 modelPoint;
uniform vec3 bounds;
uniform float day;
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){
  vec2 u=fract(p);u=u*u*(3.-2.*u);
  p=floor(p);
  return mix(mix(hash(p),hash(p+vec2(1.,0.)),u.x),mix(hash(p+vec2(0.,1.)),hash(p+1.),u.x),u.y);
}
void main(){
  vec3 n=normalize(norm), eye=normalize(localEye-pos);
  vec3 v=reflect(-eye,n);
  float up=max(n.y,0.),f=pow(1.-clamp(dot(eye,n),0.,1.),4.);
  // Top surfaces need two independent axes for the grain and weave.
  vec2 uv = abs(n.y)>.65 ? pos.xz : vec2(pos.x+pos.z, pos.y);
  float footprint=max(length(dFdx(uv)),length(dFdy(uv)));
  float detail=1.-smoothstep(.002,.013,footprint);
  float speck = (hash(floor(uv*240.))-.5)*detail;
  float grain = noise(uv*vec2(48.,1.7));
  vec3 albedo=paint;
  #ifdef TIMBER
    float bend=noise(uv*vec2(4.,.83));
    float wood = noise(uv*vec2(102.,4.)+grain*1.45+bend*4.);
    float ring=sin(uv.x*185.+bend*19.+wood*2.);
    albedo *= .68+.35*wood+.31*grain+detail*.085*ring+.09*speck;
  #elif defined(MARBLE)
    float cloud=noise(uv*.88)+.5*noise(uv*2.6)+.16*noise(uv*7.)+.067*noise(uv*19.);
    float vein = abs(sin(cloud*5.1+uv.x*1.1+uv.y*.56));
    albedo *= .77+.15*cloud-.21*exp(-vein*13.)+.052*speck;
  #elif defined(SOFT)
    vec2 yarn=sin(uv*vec2(696.,819.));
    vec3 cut=abs(modelPoint);
    float seam=max(min(cut.x,cut.y),max(min(cut.y,cut.z),min(cut.z,cut.x)));
    float piping=1.-smoothstep(.001,.011+fwidth(seam),abs(seam-.4));
    albedo *= (.938+.124*noise(uv*15.)+.13*detail*yarn.x*yarn.y+.18*speck)*(1.-.26*piping);
  #else
    albedo *= 1.+speck*.09;
  #endif
  float wall = min(bounds.x-abs(pos.x),bounds.z-abs(pos.z));
  float soffit = bounds.y-pos.y;
  float edges = min(abs(wall),abs(soffit));
  float ao = (.5+.5*smoothstep(0.,.27,pos.y))*(.74+.26*smoothstep(0.,.33,edges));
  float windowLight = smoothstep(-bounds.x-.5,bounds.x,pos.x);
  // Project the side window, sill and glazing bars into the room. The
  // light stops at the ceiling line even on the far side of a narrow room.
  float distanceToPane = max(0.,bounds.x-pos.x);
  float sourceY = pos.y+distanceToPane*.73;
  float sourceZ = pos.z-distanceToPane*.56;
  float opening = 1.-smoothstep(bounds.y-.26,bounds.y+.1,sourceY);
  opening *= 1.-smoothstep(bounds.z-.35,bounds.z,abs(sourceZ));
  float pitch=2.*bounds.z/floor(2.*bounds.z/1.84+.5);
  float bar = abs(fract((sourceZ+bounds.z)/pitch+.5)-.5);
  float direct = opening*smoothstep(.016,.061+distanceToPane*.009,bar);
  float sun = max(dot(n,normalize(vec3(1.,.73,-.56))),0.);
  float cove = exp(-abs(soffit)*2.9)*(.18+exp(-abs(wall-.28)*2.));
  float wash = pow(.5+.5*cos((abs(n.z)>.6 ? pos.x:pos.z)*3.14159),4.)*smoothstep(.55,bounds.y,pos.y);
  vec3 lightFromGlass = vec3(.25,.34,.41)+up*vec3(.21,.25,.28)+n.x*.16+n.z*.054
    + windowLight*vec3(.35,.47,.57)+sun*direct*vec3(1.42,1.31,1.09);
  vec3 lamps = vec3(1.,.694,.412)*(.98*cove+wash*.67);
  vec3 lighting = mix(vec3(.27,.24,.24)+up*.25,vec3(.29,.25,.214)+lightFromGlass,day)
    +lamps*(1.22-.62*day);
  vec3 color=albedo*ao*lighting;
  // Warm bounced light just above the baseboard and beneath the coves.
  float bounce=exp(-abs(wall)*3.8)*(exp(-abs(pos.y-.12)*5.)+.75*exp(-abs(soffit-.22)*3.8));
  color+=albedo*vec3(.78,.41,.16)*bounce;
  float gloss=pow(max(dot(v,normalize(vec3(.68,.24,-.54))),0.),22.);
  float shine=pow(max(0.,.5+.5*sin(v.x*9.+v.z*11.)),6.);
  #ifdef BRASS
    float brush=noise(uv*vec2(3.,186.))-.5;
    color = albedo*(.36+shine*1.38+1.35*gloss+f*.64+.4*max(0.,v.y)) + vec3(.48,.31,.13)*shine;
    color*=1.+brush*.34*detail;
  #elif defined(MARBLE)
    float pane=smoothstep(.25,.66,v.x)*smoothstep(.0,.26,v.y);
    float bars=smoothstep(.025,.09,abs(fract(v.z*4.5)-.5));
    color += (f*.16+gloss*.16+shine*.04+day*pane*bars*.16)*mix(vec3(1.,.89,.77),vec3(.82,.94,1.),day);
  #elif defined(SOFT)
    color += (f*.086+.045*shine)*vec3(1.,.83,.67);
  #elif defined(LEAF)
    if(paint.g>paint.r){
      float ribs=abs(fract(16.*(modelPoint.y-.41*abs(modelPoint.x)))-.5);
      float midrib=1.-smoothstep(.003,.024+fwidth(modelPoint.x),abs(modelPoint.x));
      color*=.69+.41*(modelPoint.y+.5)+.33*ribs;
      color+=paint*vec3(.95,1.,.45)*(.27*midrib+.65*day*max(0.,-n.x));
      color+=vec3(.072,.10,.036)*f;
    } else color+=vec3(.21,.17,.12)*gloss;
  #else
    color += vec3(.07,.052,.035)*(f+gloss);
  #endif
  gl_FragColor=vec4(max(vec3(.001),color),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

type Dimensions = [number, number, number]
function Pieces({ batch, shape, dimensions }: { batch: Batch; shape: Shape; dimensions: Dimensions }) {
  const items = batch.groups.get(shape)!
  const ref = useRef<InstancedMesh>(null!)
  const rounded = useMemo(
    () => (shape === 'soft' ? new RoundedBoxGeometry(1, 1, 1, 2, 0.16) : undefined),
    [shape],
  )
  useEffect(() => () => rounded?.dispose(), [rounded])
  const dark = useTour((s) => s.layers.includes('night'))
  const uniforms = useMemo(
    () => ({ bounds: { value: dimensions }, day: { value: dark ? 0 : 1 } }),
    [dimensions, dark],
  )
  useLayoutEffect(() => {
    const mesh = ref.current
    items.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [items])
  return (
    <instancedMesh ref={ref} args={[rounded, undefined, items.length]} raycast={ignore} frustumCulled>
      {rounded ? null : shape === 'round' ? (
        <cylinderGeometry args={[0.5, 0.5, 1, 32]} />
      ) : shape === 'leaf' || shape === 'bulb' ? (
        <sphereGeometry args={[0.5, 14, 10]} />
      ) : (
        <boxGeometry />
      )}
      {shape === 'glow' || shape === 'bulb' ? (
        <meshBasicMaterial color={[3.4, 2.7, 1.9]} />
      ) : (
        <shaderMaterial
          defines={{ [shape.toUpperCase()]: 1 }}
          uniforms={uniforms}
          vertexShader={vertex}
          fragmentShader={fragment}
        />
      )}
    </instancedMesh>
  )
}
export function Finishes({ batch, dimensions }: { batch: Batch; dimensions: Dimensions }) {
  return (
    <>
      {Array.from(batch.groups.keys(), (shape) => (
        <Pieces key={shape} batch={batch} shape={shape} dimensions={dimensions} />
      ))}
    </>
  )
}
