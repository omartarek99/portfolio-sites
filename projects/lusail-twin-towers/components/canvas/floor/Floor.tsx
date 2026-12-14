import { useEffect, useMemo, useRef } from 'react'
import { Edges } from '@react-three/drei'
import { Anchor } from '../Anchor'
import { animated, useSpring } from '@react-spring/three'
import { useFrame } from '@react-three/fiber'
import { Color, Group, DoubleSide, Float32BufferAttribute, Shape, ShapeGeometry, Vector2 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Room, Category } from '@/lib/schemas'
import { findTower, furniture, roomTypes } from '@/lib/building'
import { bounds } from '@/lib/procedural/polygon'
import { canEnter, pinsFor } from '@/lib/procedural/floorLayouts'
import { placeFurniture } from '@/lib/procedural/furniturePlacement'
import { goToRoom, patch, roomsOf, sceneFloor, state, useTour } from '@/lib/store'
import { Batch, Instances, ignore } from '../Batch'
import { furnish } from './Furniture'
import { Model } from '../Model'
import { translate } from '@/lib/i18n'
import { slab } from '../tower/TwinTowers'
import assets from '@/data/assets.json'

function pad(room: Room) {
  const shape = new Shape(room.polygon.map(([x, z]) => new Vector2(x, -z)))
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2)
}
function materialColor(r: Room) {
  const type = roomTypes[r.typeId]
  const c = new Color(type.color)
  if (type.category !== 'service') c.lerp(new Color('#ede6d9'), 0.64)
  if (['office-vip', 'boardroom'].includes(r.typeId)) c.set('#c4986e')
  if (r.typeId === 'cafe-kitchen') c.set('#ac9f8f')
  return c
}
function interior(
  rooms: Room[],
  filter: Category | null,
  selected: string | null,
  show: boolean,
  amenities: boolean,
  view: boolean,
) {
  const batch = new Batch()
  const models: { url: string; x: number; z: number; rotation: number; scale: number }[] = []
  const floors = rooms.map((r) => {
    const type = roomTypes[r.typeId]
    const c = materialColor(r)
    const geo = pad(r).toNonIndexed()
    const dim = (filter && filter !== type.category) || (selected && r.id !== selected)
    if (dim) c.multiplyScalar(0.32)
    const tint = new Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3)
    for (let i = 0; i < tint.count; i++) tint.setXYZ(i, c.r, c.g, c.b)
    geo.setAttribute('color', tint)
    if (filter && dim) return geo
    const b = bounds(r.polygon)
    r.polygon.forEach(([x, z], i) => {
      const [x1, z1] = r.polygon[(i + 1) % r.polygon.length],
        dx = x1 - x,
        dz = z1 - z
      const length = Math.hypot(dx, dz),
        angle = -Math.atan2(dz, dx)
      if (length < 0.001) return
      const door = r.doors.find((d) => d.wallIndex === i)
      const ext = r.glazedWalls.includes(i)
      const glazed =
        ext || (!!door && ['meeting', 'office', 'serviced', 'retail'].includes(type.category))
      const h = ext ? 2.92 : dim ? 1.3 : r.typeId === 'lobby-main' ? 4.15 : 2.9
      const bit = (a: number, end: number) => {
        const mid = (a + end) * 0.5,
          len = end - a
        if (len <= 0.01) return
        batch.at(x + (dx * mid) / length, 0.01, z + (dz * mid) / length, angle)
        if (glazed) {
          batch.add('glass', ext ? '#6bb0cc' : '#a2cdda', 0, h * 0.5, 0, len, h, 0.066)
          const n = Math.ceil(len / 2.35)
          for (let k = 0; k < n; k++)
            batch.box('#5e6970', (k * len) / n - len / 2, h * 0.5, 0, 0.063, h, 0.078)
          if (!ext) batch.add('glass', '#fffdf2', 0, 1.29, 0, len, 0.52, 0.077)
        } else batch.box(dim ? '#aaadb1' : '#ebe5d9', 0, h * 0.5, 0, len, h, 0.12)
        batch.box(glazed ? '#576975' : '#fff7e9', 0, h, 0, len, 0.065, 0.15)
        batch.box('#8d8173', 0, 0.094, 0, len, 0.17, 0.15)
        batch.add('shade', '#473827', 0, 0.007, 0, len, 0.011, 0.32)
        if (ext && !view) batch.add('glow', '#f1c782', 0, 0.17, 0, len, 0.025, 0.16)
      }
      if (door) {
        const p = door.t * length
        bit(0, p - door.width / 2)
        bit(p + door.width / 2, length)
        batch.at(x + dx * door.t, 0, z + dz * door.t, angle)
        for (const j of [-1, 1]) batch.box('#a3794e', (door.width / 2) * j, 1.11, 0, 0.061, 2.22, 0.16)
        if (h > 2.22) batch.box('#a3794e', 0, 2.22, 0, door.width, 0.063, 0.16)
      } else bit(0, length)
    })
    if (show && (!selected || r.id === selected))
      for (const p of placeFurniture(r)) {
        const spec = furniture.items[p.itemId]
        const file = spec.model ?? '/models/furniture/' + p.itemId + '.glb'
        if ((assets as string[]).includes(file)) models.push({ ...p, url: file })
        else {
          batch.at(p.x, 0.023, p.z, p.rotation, p.scale)
          furnish(batch, p.itemId)
        }
      }
    if (amenities && type.category === 'core') {
      batch.at(b.x, 0, b.z)
      batch.add('glow', '#ffcb76', 0, 0.04, 0, b.w - 0.2, 0.03, 0.14)
    }
    return geo
  })
  const merged = mergeGeometries(floors)
  floors.forEach((f) => f.dispose())
  return { batch, merged, models }
}
function Hit({
  room: r,
  show,
  focus,
  hover,
}: {
  room: Room
  show: boolean
  focus: boolean
  hover: boolean
}) {
  const geo = useMemo(() => pad(r), [r])
  useEffect(() => () => geo.dispose(), [geo])
  const b = bounds(r.polygon)
  const lang = useTour((s) => s.lang),
    reduced = useTour((s) => s.reduced)
  const type = roomTypes[r.typeId]
  const props = useSpring({
    opacity: hover ? 0.4 : focus ? 0.14 : 0,
    config: { tension: 280, friction: 26 },
    immediate: reduced,
  })
  return (
    <group>
      <mesh
        geometry={geo}
        position-y={0.056}
        onPointerMove={(e) => {
          e.stopPropagation()
          if (state().hover !== r.id) patch({ hover: r.id })
        }}
        onPointerOut={() => {
          if (state().hover === r.id) patch({ hover: null })
        }}
        onClick={(e) => {
          e.stopPropagation()
          if (e.delta < 6) void goToRoom(r.id)
        }}
      >
        <animated.meshBasicMaterial
          color={hover ? '#ffe192' : type.color}
          transparent
          opacity={props.opacity}
          side={DoubleSide}
          depthWrite={false}
        />
        {(focus || hover) && <Edges color="#fff0b6" linewidth={2} />}
      </mesh>
      {(show || hover) && (
        <Anchor
          center
          position={[b.x, hover ? 3.9 : 2.6, b.z]}
          zIndexRange={hover ? [8, 7] : [4, 1]}
          style={{ pointerEvents: 'none' }}
        >
          <div className={'roomTag ' + (hover ? 'over' : '')}>
            <i style={{ background: type.color }} />
            {r.name[lang]}
            {hover && r.capacity > 0 && (
              <span>
                {' '}
                · {r.capacity} {translate(lang)('people')}
              </span>
            )}
          </div>
        </Anchor>
      )}
    </group>
  )
}
function Cars({ room }: { room: Room }) {
  const lift = useRef<Group>(null!)
  const b = bounds(room.polygon)
  useFrame(({ clock }) => {
    if (!state().reduced) lift.current.position.y = 0.2 + 1.25 * (1 + Math.sin(clock.elapsedTime * 1.5))
  })
  return (
    <group position={[b.x, 0, b.z]}>
      <group ref={lift}>
        <mesh raycast={ignore}>
          <boxGeometry args={[1.85, 0.1, 1.64]} />
          <meshBasicMaterial color="#ffd487" />
        </mesh>
        <mesh raycast={ignore} position-y={-0.6}>
          <boxGeometry args={[1.75, 1.13, 1.58]} />
          <meshStandardMaterial color="#a39b87" />
        </mesh>
      </group>
    </group>
  )
}
export default function Floor() {
  const s = useTour(),
    f = sceneFloor(s),
    rooms = roomsOf(s),
    { tower, room, filter, layers, view } = s
  const t = findTower(tower),
    { width, depth, cornerRadius } = t.footprint
  const model = f.model ?? '/models/floors/' + tower + '-' + f.level + '.glb'
  const custom = (assets as string[]).includes(model)
  const geometry = useMemo(() => slab(width, depth, cornerRadius, 0.64), [width, depth, cornerRadius])
  const furniture = layers.includes('furniture'),
    amenities = layers.includes('amenities')
  const { batch, merged, models } = useMemo(
    () => interior(rooms, filter, room, furniture, amenities, view),
    [rooms, filter, room, furniture, amenities, view],
  )
  useEffect(() => () => merged.dispose(), [merged])
  useEffect(() => () => geometry.dispose(), [geometry])
  const h = view ? Math.max(34, 4 * f.level) : 0
  return (
    <group position-y={0}>
      {!view &&
        [1, 2, 3].map((n) => (
          <mesh key={n} geometry={geometry} raycast={ignore} position-y={-0.68 - n * 1.64}>
            <meshStandardMaterial color="#688499" transparent opacity={0.24 / n} depthWrite={false} />
          </mesh>
        ))}
      <mesh geometry={geometry} position-y={-0.651} receiveShadow raycast={ignore}>
        <meshStandardMaterial color="#897766" metalness={0.32} roughness={0.45} />
      </mesh>
      {custom ? (
        <Model url={model} />
      ) : (
        <>
          <mesh geometry={merged} raycast={ignore} receiveShadow>
            <meshStandardMaterial vertexColors roughness={0.73} side={DoubleSide} />
          </mesh>
          <Instances batch={batch} shadow={s.tier === 'high'} />
          {models.map((m, i) => (
            <group key={i} position={[m.x, 0, m.z]} rotation-y={m.rotation} scale={m.scale}>
              <Model url={m.url} />
            </group>
          ))}
        </>
      )}
      {amenities &&
        furniture &&
        rooms.filter((r) => r.typeId === 'elevator-bank').map((r) => <Cars key={r.id} room={r} />)}
      {s.mode !== 'cinematic' &&
        !view &&
        rooms
          .filter(
            (r) =>
              canEnter(r) &&
              (!room || r.id === room) &&
              (!filter || roomTypes[r.typeId].category === filter),
          )
          .map((r) => (
            <Hit
              key={r.id}
              room={r}
              focus={room === r.id}
              hover={!room && r.id === s.hover}
              show={
                !room &&
                ((layers.includes('labels') && roomTypes[r.typeId].category !== 'core') ||
                  (amenities && roomTypes[r.typeId].category === 'core'))
              }
            />
          ))}
      {s.mode !== 'cinematic' &&
        !h &&
        layers.includes('notes') &&
        pinsFor(f, rooms).map(({ note, room: r }) => {
          const b = bounds(r.polygon)
          return (
            <Anchor key={r.id} center position={[b.x, 4, b.z]} zIndexRange={[6, 5]}>
              <button
                aria-label={note.text[s.lang]}
                title={note.text[s.lang]}
                className={'notePin ' + note.sentiment}
                onClick={() => patch({ modal: 'notes' })}
              >
                <span aria-hidden>i</span>
              </button>
            </Anchor>
          )
        })}
    </group>
  )
}
