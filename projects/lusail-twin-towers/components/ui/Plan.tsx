import { useText } from '@/lib/i18n'
import { bounds } from '@/lib/procedural/polygon'
import { canEnter, pinsFor } from '@/lib/procedural/floorLayouts'
import { findTower, roomTypes } from '@/lib/building'
import { placeFurniture } from '@/lib/procedural/furniturePlacement'
import { frame, goToRoom, patch, roomsOf, sceneFloor, useTour } from '@/lib/store'
import type { Room } from '@/lib/schemas'
import { Maximize2, Compass } from 'lucide-react'

function Contents({ r }: { r: Room }) {
  return (
    <g fill="#f7eedc" opacity={0.4}>
      {placeFurniture(r).map((p, i) => (
        <g
          key={i}
          transform={
            'translate(' +
            p.x +
            ' ' +
            p.z +
            ') rotate(' +
            (-p.rotation * 180) / Math.PI +
            ') scale(' +
            p.scale +
            ')'
          }
        >
          {p.itemId === 'plant' || p.itemId === 'cafe' ? (
            <circle r={p.itemId === 'plant' ? 0.28 : 0.53} />
          ) : (
            <rect x={-0.61} y={-0.42} width={1.22} height={0.81} rx=".09" />
          )}
        </g>
      ))}
    </g>
  )
}
export default function Plan({ mini = false, preview = false }: { mini?: boolean; preview?: boolean }) {
  const s = useTour(),
    { lang, t } = useText()
  const rooms = roomsOf(s)
  const { width: w, depth: d, cornerRadius: r } = findTower(s.tower).footprint
  const active = rooms.find((room) => room.id === s.room)
  const view = active && s.render === 'fallback' && !mini ? bounds(active.polygon) : null
  const viewBox = view
    ? [view.x0 - 1, view.z0 - 1, view.w + 2, view.d + 2]
    : [-w / 2 - 1, -d / 2 - 1, w + 2, d + 2]
  return (
    <div
      className={mini ? 'mini glass' : preview ? 'plan preview' : 'plan glass'}
      aria-label={t('plan')}
    >
      {mini && (
        <div>
          <Compass size={14} />
          {t('plan')}
          <Maximize2 size={13} />
        </div>
      )}
      <svg
        viewBox={viewBox.join(' ')}
        aria-label={mini ? t('minimap') : t('plan')}
        role="img"
        onClick={(e) => {
          if (!mini) return
          const svg = e.currentTarget,
            p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
          frame.pan = [p.x, p.y]
          window.dispatchEvent(new Event('marina-pan'))
        }}
      >
        <rect
          x={-w / 2}
          y={-d / 2}
          width={w}
          height={d}
          rx={r}
          fill="#283646"
          stroke="#d6c9ad"
          strokeWidth=".13"
        />
        {rooms.map((room) => {
          const b = bounds(room.polygon),
            type = roomTypes[room.typeId],
            lit = s.hover === room.id || s.room === room.id
          const dim = !!s.filter && type.category !== s.filter,
            enabled = !mini && !preview && canEnter(room) && !dim
          return (
            <g
              key={room.id}
              opacity={dim ? 0.15 : 1}
              className={enabled ? 'selectable' : ''}
              onPointerEnter={() => {
                if (enabled) patch({ hover: room.id })
              }}
              onPointerLeave={() => {
                if (enabled) patch({ hover: null })
              }}
              onClick={enabled ? () => goToRoom(room.id) : undefined}
            >
              <polygon
                points={room.polygon.map((p) => p.join(',')).join(' ')}
                stroke={lit ? '#fff5ce' : type.color}
                strokeWidth={lit ? 0.19 : 0.09}
                fill={type.color}
                fillOpacity={lit ? 0.8 : 0.32}
              />
              {!mini && s.layers.includes('furniture') && <Contents r={room} />}
              {!mini && canEnter(room) && (
                <text
                  x={b.x}
                  y={b.z}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={Math.min(0.86, ((b.w - 0.18) * 1.72) / room.name[lang].length)}
                  stroke="#07121d"
                  strokeWidth=".17"
                  paintOrder="stroke"
                  fill="white"
                >
                  {room.name[lang]}
                </text>
              )}
            </g>
          )
        })}
        {!mini &&
          !preview &&
          s.layers.includes('notes') &&
          pinsFor(sceneFloor(s), rooms).map(({ room, note }) => {
            const b = bounds(room.polygon)
            return (
              <g key={room.id} onClick={() => patch({ modal: 'notes' })} className="selectable">
                <title>{note.text[lang]}</title>
                <circle
                  cx={b.x}
                  cy={b.z - 0.79}
                  r=".56"
                  fill={note.sentiment === 'mixed' ? '#f9bb72' : '#7dddaf'}
                />
                <text
                  x={b.x}
                  y={b.z - 0.52}
                  textAnchor="middle"
                  fill="#071426"
                  fontSize=".77"
                  fontWeight="bold"
                >
                  i
                </text>
              </g>
            )
          })}
        {mini && (
          <g id="direction">
            <path d="M0 0L-6 10L6 10Z" fill="#fff0b8" opacity=".47" />
            <circle r="1.35" fill="#ffe5ac" />
          </g>
        )}
      </svg>
    </div>
  )
}
