import { motion } from 'framer-motion'
import {
  Armchair,
  ArrowRight,
  Box,
  ChevronRight,
  Layers,
  List,
  Map as PlanIcon,
  MessageCircle,
  Moon,
  MousePointer2,
  Scan,
  Tags,
  Accessibility,
  Sun,
  Rotate3D,
} from 'lucide-react'
import { building, categories, findTower, getTenant, levels, levelName, roomTypes } from '@/lib/building'
import { useText } from '@/lib/i18n'
import {
  back,
  enterTour,
  frame,
  goToFloor,
  goToRoom,
  isInside,
  layer,
  patch,
  roomList,
  roomsOf,
  sceneFloor,
  sync,
  useTour,
} from '@/lib/store'
import { layerKeys } from '@/lib/urlSync'
import { ReturnIcon, rise } from './Story'
import FloorIndex from './FloorIndex'
import RoomPanel from './RoomPanel'
import Plan from './Plan'

export const layerIcons = {
  plan: PlanIcon,
  labels: Tags,
  furniture: Armchair,
  amenities: Accessibility,
  notes: MessageCircle,
  night: Moon,
}
export function LayersPanel() {
  const s = useTour(),
    { t } = useText()
  return (
    <div className="layerRow">
      {layerKeys.map((k) => {
        const Icon = k === 'night' && s.layers.includes(k) ? Sun : layerIcons[k]
        return (
          <button
            key={k}
            className="layer"
            aria-label={t(k)}
            aria-pressed={s.layers.includes(k)}
            title={t(k)}
            onClick={() => layer(k)}
          >
            <Icon size={18} />
            <span>{t(k)}</span>
          </button>
        )
      })}
    </div>
  )
}
export function Legend() {
  const s = useTour(),
    { t, lang } = useText(),
    rooms = roomsOf(s)
  const items = categories.filter(
    (c) => c.category !== 'service' && rooms.some((r) => roomTypes[r.typeId].category === c.category),
  )
  return (
    <div className="legend" data-lenis-prevent>
      <button aria-pressed={!s.filter} onClick={() => patch({ filter: null })}>
        {t('all')}
      </button>
      {items.map((c) => (
        <button
          key={c.category}
          aria-pressed={s.filter === c.category}
          onClick={() => patch({ filter: s.filter === c.category ? null : c.category, hover: null })}
        >
          <i style={{ background: c.color }} />
          {c.categoryName[lang]}{' '}
          <b>{rooms.filter((r) => roomTypes[r.typeId].category === c.category).length}</b>
        </button>
      ))}
    </div>
  )
}
function TowerFallback() {
  const s = useTour(),
    { lang } = useText()
  return (
    <div className="towerFallback">
      {building.towers.map((v) => (
        <div key={v.id} className={s.tower === v.id ? 'active' : ''}>
          {levels[v.id]
            .filter((f) => f.level >= 0)
            .reverse()
            .map((f) => (
              <button
                key={f.id}
                title={f.label[lang]}
                style={
                  {
                    '--tint': categories.find((c) => c.category === f.category)!.color,
                  } as React.CSSProperties
                }
                onClick={() => goToFloor(v.id, f.level)}
              >
                {(f.tenantId || !f.level || f.level === v.aboveGroundFloors) && (
                  <b>{levelName(f.level)}</b>
                )}
              </button>
            ))}
        </div>
      ))}
    </div>
  )
}
export default function Explorer() {
  const s = useTour(),
    { lang, t } = useText(),
    inside = isInside(s)
  const f = sceneFloor(s),
    a = findTower(s.tower),
    rooms = roomList(s),
    tenant = getTenant(f.tenantId)
  const room = rooms.find((r) => r.id === s.room),
    cinema = s.mode === 'cinematic'
  const plan = s.render === 'fallback' || s.layers.includes('plan')
  const toggleFull = () => {
    patch({ full: !s.full, planRooms: null, filter: null, hover: null })
    sync()
  }
  return (
    <>
      <div aria-live="polite" className="sr-only">
        {a.label[lang]} · {levelName(f.level)} · {room?.name[lang] ?? f.label[lang]}
      </div>
      {!inside && s.render === 'fallback' && <TowerFallback />}
      {!cinema && (
        <div className="crumbs">
          <button onClick={() => back()} title={t('back')} aria-label={t('back')}>
            <ReturnIcon />
          </button>
          <button
            onClick={() => {
              if (inside) patch({ mode: 'explore', room: null, view: false, full: false, filter: null })
              sync()
            }}
          >
            {a.label[lang]}
          </button>
          {inside && (
            <>
              <ChevronRight className="flip" />
              <button onClick={() => goToFloor(s.tower, f.level)}>
                {t('floor')} {levelName(f.level)}
              </button>
            </>
          )}
          {room && (
            <>
              <ChevronRight className="flip" />
              <span>{room.name[lang]}</span>
            </>
          )}
        </div>
      )}
      {!cinema && !inside && (
        <motion.section {...rise} className="exploreHead">
          <div>
            <div className="eyebrow">{t('index')}</div>
            <h2>{a.label[lang]}</h2>
            <p>{t('freeCopy')}</p>
            <div className="quick" data-lenis-prevent>
              <button onClick={() => enterTour(s.tower)}>
                <b>
                  <Rotate3D size={16} />
                </b>
                <span>{t('journey')}</span>
                <ArrowRight className="flip" size={15} />
              </button>
              {s.render !== 'fallback' && (
                <button onClick={() => patch({ exterior: !s.exterior, hover: null })}>
                  <b>
                    <Box size={16} />
                  </b>
                  <span>{t(s.exterior ? 'showStack' : 'showOutside')}</span>
                  <ArrowRight className="flip" size={15} />
                </button>
              )}
              {building.journey[s.tower].map(({ level: n }) => {
                const target = levels[s.tower].find((l) => l.level === n)!
                return (
                  <button key={n} onClick={() => goToFloor(s.tower, n)}>
                    <b>{levelName(n)}</b>
                    <span>{target.label[lang]}</span>
                    <ArrowRight className="flip" size={15} />
                  </button>
                )
              })}
            </div>
          </div>
        </motion.section>
      )}
      <FloorIndex />
      {inside && !room && (
        <>
          <div className="floorHead">
            <span className="sectionLabel">{t('illustrative')}</span>
            <h2>{f.label[lang]}</h2>
            <button className="roomsOpen" onClick={() => patch({ modal: 'rooms' })}>
              <List size={15} />
              {t('rooms')} ({rooms.length})
            </button>
            {tenant?.id === 'regus' && (
              <button className="demo" aria-pressed={s.full} onClick={toggleFull}>
                <Box size={15} />
                {t('full')}
              </button>
            )}
          </div>
          <div className="sr-only focus-within:not-sr-only accessibleRooms">
            <ul>
              {rooms.map((r) => (
                <li key={r.id}>
                  <button onClick={() => goToRoom(r.id)}>{r.name[lang]}</button>
                </li>
              ))}
            </ul>
          </div>
          <Legend />
          {plan ? <Plan /> : <Plan mini />}
          {s.render === 'fallback' && <div className="planOnly">{t('planMode')}</div>}
          {!plan && (
            <div className="tips">
              <Rotate3D size={15} />
              {t('drag')}
              <i />
              <MousePointer2 size={14} />
              {t('scrollZoom')}
            </div>
          )}
          <div className="desktopLayers glass">
            <LayersPanel />
          </div>
          <div className="phoneLayers">
            <button
              className="circle"
              onClick={() => patch({ modal: 'layers' })}
              aria-label={t('layers')}
            >
              <Layers size={18} />
            </button>
          </div>
          {!plan && (
            <button
              className="recenter glass"
              onClick={() => {
                frame.reset++
                window.dispatchEvent(new Event('marina-pan'))
              }}
              aria-label={t('reset')}
            >
              <Scan size={17} />
            </button>
          )}
          {s.layers.includes('notes') && (
            <button className="notesOpen glass" onClick={() => patch({ modal: 'notes' })}>
              <MessageCircle size={14} />
              {t('notes')}
            </button>
          )}
        </>
      )}
      {room && (
        <>
          <RoomPanel room={room} />
          {s.render === 'fallback' && <Plan />}
        </>
      )}
    </>
  )
}
