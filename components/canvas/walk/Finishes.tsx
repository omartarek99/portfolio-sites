import { useEffect, useLayoutEffect, useRef, useMemo } from 'react'
import { InstancedMesh } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Batch, ignore, type Shape } from '../Batch'

const vertex = `
varying vec3 pos, norm, paint, localEye;
void main(){
  mat4 transform = modelMatrix*instanceMatrix;
  vec4 p = transform * vec4(position,1.);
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
uniform vec3 bounds;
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
  vec2 uv = vec2(pos.x+pos.z, pos.y+pos.z*.13);
  float speck = hash(floor(uv*620.))-.5;
  float grain = noise(uv*vec2(48.,1.7));
  vec3 albedo=paint;
  #ifdef TIMBER
    float wood = noise(uv*vec2(102.,4.)+grain*1.45);
    albedo *= .68+.35*wood+.31*grain+.09*speck;
  #elif defined(MARBLE)
    float cloud=noise(uv*.88)+.5*noise(uv*2.6)+.16*noise(uv*7.)+.067*noise(uv*19.);
    float vein = abs(sin(cloud*5.1+uv.x*1.1+uv.y*.56));
    albedo *= .77+.15*cloud-.21*exp(-vein*13.)+.052*speck;
  #else
    albedo *= 1.+speck*.09;
  #endif
  float wall = min(bounds.x-abs(pos.x),bounds.z-abs(pos.z));
  float soffit = bounds.y-pos.y;
  float edges = min(abs(wall),abs(soffit));
  float ao = (.5+.5*smoothstep(0.,.27,pos.y))*(.74+.26*smoothstep(0.,.33,edges));
  float windowLight = smoothstep(-bounds.x-.5,bounds.x,pos.x);
  float sun = max(dot(n,normalize(vec3(.88,.47,-.55))),0.);
  float direct = smoothstep(-1.5,1.7,pos.x + pos.y*.36) * (.19+.81*smoothstep(.04,.13,abs(fract((pos.z+.56*(bounds.x-pos.x))/1.8)-.5)));
  float cove = exp(-abs(soffit)*2.9)*(.18+exp(-abs(wall-.28)*2.));
  float wash = pow(.5+.5*cos((abs(n.z)>.6 ? pos.x:pos.z)*3.14159),4.)*smoothstep(.55,bounds.y,pos.y);
  vec3 lighting = vec3(.47,.415,.40)+up*vec3(.36,.32,.32)+n.x*.12+n.z*.035
    +windowLight*vec3(.18,.22,.31)
    +sun*direct*vec3(1.12,.81,.51)
    +vec3(1.,.65,.32)*(1.2*cove+wash*.9);
  vec3 color=albedo*ao*lighting;
  float gloss=pow(max(dot(v,normalize(vec3(.68,.24,-.54))),0.),22.);
  float shine=pow(max(0.,.5+.5*sin(v.x*9.+v.z*11.)),6.);
  #ifdef BRASS
    color = albedo*(.36+shine*1.38+1.35*gloss+f*.64+.4*max(0.,v.y)) + vec3(.48,.31,.13)*shine;
  #elif defined(MARBLE)
    color += (f*.16+gloss*.16+shine*.04)*vec3(1.,.89,.77);
  #elif defined(SOFT)
    color += (f*.086+.045*shine)*vec3(1.,.83,.67);
  #elif defined(LEAF)
    color+=paint*(.12+.54*max(0.,-n.x))+vec3(.10,.13,.045)*f;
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
  const uniforms = useMemo(() => ({ bounds: { value: dimensions } }), [dimensions])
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
