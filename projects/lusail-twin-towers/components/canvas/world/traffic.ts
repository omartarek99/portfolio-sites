import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  Vector3,
  CurvePath,
  LineCurve3,
  QuadraticBezierCurve3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { avenue, coachwork, type Fleet } from './streetscape'

const point = (x: number, z: number) => new Vector3(x, -0.085, z)
const lane = (x: number, z: number) => point(...avenue(x, z))

// Each bend is tangent to both of its straight road segments. Sample by
// distance along the route so vehicles maintain their speed through a turn.
function road(from: Vector3, to: Vector3, start?: Vector3, corner?: Vector3, end?: Vector3) {
  const path = new CurvePath<Vector3>()
  if (start && corner && end) {
    path.add(new LineCurve3(from, start))
    path.add(new QuadraticBezierCurve3(start, corner, end))
    path.add(new LineCurve3(end, to))
  } else path.add(new LineCurve3(from, to))
  return path
}
export function traffic(street: Fleet) {
  const vehicles = street.cars.map(([x, y, z, w, h, d, yaw], i) => ({
    pos: new Vector3(x, y, z),
    yaw,
    w,
    h,
    d,
    color: street.colors[i],
    speed: 0,
    offset: 0,
    path: null as CurvePath<Vector3> | null,
  }))
  const paint = ['#f5f5f2', '#405672', '#a5a7a2', '#902c20', '#eae2d6', '#17212c', '#c2b59b', '#188489']
  const flow = (path: CurvePath<Vector3>, speed: number, number: number, offset: number) => {
    const spacing = path.getLength() / number
    for (let i = 0; i < number; i++) {
      const w = 0.94 + ((i * 11) % 5) * 0.025
      vehicles.push({
        pos: new Vector3(),
        yaw: 0,
        w,
        h: w * (i % 4 === 0 ? 1.14 : 1),
        d: w,
        color: paint[(vehicles.length * 5) % paint.length],
        speed,
        offset: i * spacing + offset + Math.sin(i * 13.7) * spacing * 0.21,
        path,
      })
    }
  }
  flow(road(point(235, 42.12), point(-235, 42.12)), 6.8, 12, 14)
  flow(road(point(235, 45.94), point(-235, 45.94)), 9.25, 9, 27)
  flow(road(point(-235, 50.06), point(235, 50.06)), 8.1, 11, 7)
  // The outer lane splits around the mouth of the boulevard.
  flow(
    road(point(-235, 54.05), lane(-2.68, 274), point(44, 54.05), point(47.95, 54.05), lane(-2.68, 8)),
    6.2,
    16,
    13,
  )
  flow(
    road(lane(2.68, 274), point(245, 54.05), lane(2.68, 16), point(55.84, 54.05), point(74, 54.05)),
    5.1,
    13,
    18,
  )
  return vehicles
}
export type Vehicle = ReturnType<typeof traffic>[number]
const ahead = new Vector3()
export function drive(car: Vehicle, time: number) {
  if (!car.path) return 0
  const distance = car.offset + car.speed * time
  const length = car.path.getLength()
  const t = (distance % length) / length
  car.path.getPoint(t, car.pos)
  car.path.getPoint(Math.min(t + 0.0005, 1), ahead)
  car.yaw = Math.atan2(car.pos.x - ahead.x, car.pos.z - ahead.z)
  return distance / (0.35 * car.w)
}

// One instanced mesh for all cars. The part attribute keeps body paint,
// glazing, lamps and rotating alloy spokes independent of the car colour.
export function vehicleGeometry(count: number) {
  const body = coachwork()
  const parts: BufferGeometry[] = [body]
  const rgb = body.getAttribute('color')
  body.setAttribute(
    'part',
    new Float32BufferAttribute(
      Array.from({ length: rgb.count }, (_, i) => (rgb.getX(i) > 0.8 ? 1 : rgb.getZ(i) > 0.1 ? 2 : 0)),
      1,
    ),
  )
  function add(source: BufferGeometry, color: string, x: number, y: number, z: number, part = 0) {
    const g = source.toNonIndexed()
    source.dispose()
    g.deleteAttribute('uv')
    g.translate(x, y, z)
    const n = g.getAttribute('position').count
    const tint = new Color(color)
    const c = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) tint.toArray(c, i * 3)
    g.setAttribute('color', new Float32BufferAttribute(c, 3))
    g.setAttribute('part', new Float32BufferAttribute(new Float32Array(n).fill(part), 1))
    parts.push(g)
  }
  function box(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    part = 0,
    roll = 0,
  ) {
    add(new BoxGeometry(w, h, d).rotateZ(roll), color, x, y, z, part)
  }
  box('#111921', 0, 0.49, -2.307, 1.075, 0.314, 0.082)
  for (let j = 0; j < 4; j++) box('#687179', 0, 0.382 + j * 0.06, -2.354, 1.02, 0.014, 0.012)
  for (const end of [-1, 1]) {
    box('#e5e4de', 0, 0.456, end * 2.364, 0.418, 0.118, 0.024)
    box('#601327', 0, 0.452, end * 2.379, 0.189, 0.017, 0.008)
    for (const side of [-1, 1]) {
      const z = end * 1.465
      const rim = (r: number, w: number, x: number, tint: string) =>
        add(new CylinderGeometry(r, r, w, 16).rotateZ(Math.PI / 2), tint, x * side, 0.349, z, 6)
      rim(0.356, 0.242, 0.895, '#13161a')
      rim(0.234, 0.042, 1.022, '#9ba2a7')
      rim(0.204, 0.047, 1.024, '#222830')
      rim(0.067, 0.06, 1.03, '#b8bdc3')
      for (let i = 0; i < 4; i++)
        add(
          new BoxGeometry(0.012, 0.396, 0.036).rotateX((i * Math.PI) / 4),
          '#aeb8bf',
          side * 1.051,
          0.349,
          z,
          3,
        )
      box(
        end > 0 ? '#a4070b' : '#fff7dd',
        side * 0.623,
        0.694,
        end * 2.305,
        0.376,
        0.109,
        0.063,
        end > 0 ? 4 : 5,
      )
      box('#f5c790', side * 0.623, 0.699, end * 2.341, 0.294, 0.019, 0.008, end > 0 ? 4 : 5)
      box('#e7e1d9', side * 0.961, 0.813, end * 0.681, 0.026, 0.029, 0.208)
    }
  }
  box('#1e2226', 0, 0.313, 2.291, 1.47, 0.119, 0.07)
  box('#862025', 0, 0.743, 2.303, 0.944, 0.037, 0.04)
  for (const s of [-1, 1]) {
    box('#23282c', s * 0.677, 0.423, -2.285, 0.229, 0.123, 0.072)
    box('#b2ac9f', s * 0.597, 0.292, 2.331, 0.202, 0.048, 0.03)
    box('#20232b', s * 0.864, 1.16, 0.043, 0.055, 0.552, 0.119, 0, s * 0.34)
    box('#ffffff', s * 0.982, 1.047, -0.923, 0.206, 0.124, 0.212, 1)
    box('#c4ced6', s * 0.911, 0.947, 0.021, 0.033, 0.028, 2.264)
    box('#232933', s * 0.966, 0.325, 0, 0.028, 0.063, 2.186)
  }
  const result = mergeGeometries(parts)!
  parts.forEach((g) => g.dispose())
  result.setAttribute('spin', new InstancedBufferAttribute(new Float32Array(count), 1))
  return result
}

export const trafficVertex = `
attribute float part,spin;
varying vec3 paint,normalW,world;
varying float kind;
void main(){
 vec3 p=position;
 float aspect=length(instanceMatrix[1].xyz)/length(instanceMatrix[0].xyz);
 if(aspect>1.08 && p.y>1.3 && p.z>.6) p.z+=.52;
 if(part==3.){
   vec2 centre=vec2(.349,sign(p.z)*1.465);
   float c=cos(spin),s=sin(spin);
   p.yz=centre+mat2(c,s,-s,c)*(p.yz-centre);
 }
 if(part==3.||part==6.) p.y/=aspect;
 vec4 v=modelMatrix*instanceMatrix*vec4(p,1.);
 world=v.xyz;
 normalW=mat3(modelMatrix*instanceMatrix)*normal;
 paint=part==1.?instanceColor:color;
 kind=part;
 gl_Position=projectionMatrix*viewMatrix*v;
}`
export const trafficFragment = `
uniform float night;
varying vec3 paint,normalW,world;
varying float kind;
void main(){
 vec3 n=normalize(normalW);
 vec3 eye=normalize(cameraPosition-world);
 if(dot(n,eye)<0.) n=-n;
 vec3 ray=reflect(-eye,n);
 vec3 sun=normalize(vec3(.57,.88,-.43));
 float fresnel=pow(1.-clamp(dot(eye,n),0.,1.),4.);
 float sheen=pow(max(0.,dot(ray,sun)),52.);
 vec3 sky=mix(vec3(.082,.101,.12),vec3(.51,.73,.94),smoothstep(-.07,.4,ray.y));
 float skyline=sin(ray.x*26.+ray.z*15.)*.12+.19;
 sky*=.64+.36*smoothstep(skyline-.025,skyline+.025,ray.y);
 vec3 col=paint*(.43+.26*n.y+.62*max(0.,dot(n,sun)));
 if(abs(kind-1.)<.1)col+=sky*(.14+.53*fresnel)+vec3(1.,.91,.76)*sheen;
 if(abs(kind-2.)<.1)col=vec3(.018,.03,.044)+sky*(.23+.54*fresnel)+sheen*.72;
 col*=1.-night*.8;
 if(abs(kind-4.)<.1)col=vec3(.77,.012,.006)*(1.+night*2.);
 if(abs(kind-5.)<.1)col=vec3(1.45,1.51,1.48)*(1.+night*2.);
 col=mix(col,vec3(.54,.68,.79)*(1.-night*.87),smoothstep(54.,265.,distance(cameraPosition,world)));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
