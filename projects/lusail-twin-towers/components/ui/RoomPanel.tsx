import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Armchair,
  ArrowUpRight,
  Accessibility,
  Building,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  LockKeyhole,
  Maximize2,
  ShieldCheck,
  SquareParking,
  Sun,
  Users,
  X,
} from 'lucide-react'
import type { Room } from '@/lib/schemas'
import { getTenant, roomTypes, visitorNotes } from '@/lib/building'
import { back, cycle, itinerary, enterTour, patch, roomList, useTour } from '@/lib/store'
import { useText } from '@/lib/i18n'
import { rise } from './Story'

export default function RoomPanel({ room: r }: { room: Room }) {
  const s = useTour(),
    { lang, t } = useText(),
    panel = useRef<HTMLElement>(null)
  const [snap, setSnap] = useState(1),
    start = useRef(0)
  const type = roomTypes[r.typeId],
    tenant = getTenant(r.tenantId),
    all = roomList(s)
  const cafe = r.typeId === 'cafe-planb' || r.typeId === 'cafe-212'
  const tourIndex = itinerary(s.tower).findIndex(
    ({ level, space }) => level === s.level && space === r.typeId,
  )
  const share = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      patch({ notice: 'copied' })
      setTimeout(() => patch({ notice: '' }), 2200)
    } catch {
      window.prompt(t('share'), location.href)
    }
  }
  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null
    panel.current?.focus({ preventScroll: true })
    return () => {
      if (trigger?.isConnected) trigger.focus({ preventScroll: true })
      else document.querySelector<HTMLElement>('.roomsOpen')?.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    panel.current?.scrollTo(0, 0)
  }, [r.id])
  return (
    <motion.aside
      ref={panel}
      {...rise}
      role="region"
      aria-labelledby="roomName"
      tabIndex={-1}
      className={'panel glass snap' + snap}
      data-lenis-prevent
    >
      <div className="sheetInner">
        <button
          className="handle"
          aria-label={t('rooms')}
          onPointerDown={(e) => {
            start.current = e.clientY
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerUp={(e) => {
            const d = start.current - e.clientY
            setSnap(Math.abs(d) < 16 ? (snap + 1) % 3 : Math.min(2, Math.max(0, snap + Math.sign(d))))
          }}
        >
          <i />
        </button>
        <div className="row">
          <span className="category">
            <i style={{ background: type.color }} />
            {type.categoryName[lang]}
          </span>
          <button aria-label={t('share')} onClick={share}>
            {s.notice === 'copied' ? <ClipboardCheck size={17} /> : <Copy size={16} />}
          </button>
          <button onClick={() => back()} aria-label={t('close')}>
            <X size={19} />
          </button>
        </div>
        <h2 id="roomName">{r.name[lang]}</h2>
        {tenant && tenant.name !== r.name.en && (
          <p className="tenant">{lang === 'ar' ? tenant.ar : tenant.name}</p>
        )}
        <div className="metrics">
          <div>
            <span>
              <Users size={15} />
              {t('capacity')}
            </span>
            <strong>{r.capacity || '—'}</strong>
          </div>
          <div>
            <span>
              <Maximize2 size={15} />
              {t('area')}
            </span>
            <strong>
              {r.area_m2} <small>{t('sqm')}</small>
            </strong>
          </div>
        </div>
        <p>{r.description[lang]}</p>
        <ul className="facts">
          <li>
            <LockKeyhole />
            {t(r.access)}
          </li>
          {r.glazedWalls.length > 0 && (
            <li>
              <Sun />
              {t(cafe || r.typeId === 'boardroom' ? 'windows' : 'glazed')}
            </li>
          )}
          {r.highlights?.map((h) => (
            <li key={h.en}>{h[lang]}</li>
          ))}
          {r.tenantId === 'regus' && (
            <>
              <li>
                <Accessibility />
                {t('wheelchair')}
              </li>
              <li>
                <SquareParking />
                {t('parking')}
              </li>
              <li>
                <Armchair />
                {t('lounge')}
              </li>
              <li>
                <ShieldCheck />
                {t('security')}
              </li>
              <li>
                <Building />
                {t('common')}
              </li>
            </>
          )}
        </ul>
        {cafe && s.render === 'webgl' && (
          <button className="secondaryBtn" onClick={() => patch({ view: !s.view })}>
            {s.view ? <EyeOff size={17} /> : <Eye size={17} />}
            {t(s.view ? 'roomView' : 'view')}
          </button>
        )}
        {tourIndex >= 0 && (
          <button className="secondaryBtn" onClick={() => enterTour(s.tower, tourIndex + 1)}>
            <Eye size={17} />
            {t('journey')}
          </button>
        )}
        {tenant?.externalUrl && (
          <a className="external" href={tenant.externalUrl} target="_blank" rel="noopener noreferrer">
            {t('pricing')}
            <ArrowUpRight size={16} />
          </a>
        )}
        {s.layers.includes('notes') &&
          visitorNotes
            .filter((n) => r.notesIds?.includes(n.id))
            .map((n) => (
              <p key={n.id} className="asideNote">
                {n.text[lang]} <small>{n.lastReviewed}</small>
              </p>
            ))}
        <div className="row pageRooms">
          <button onClick={() => cycle(-1)} aria-label={t('prev')}>
            <ChevronLeft className="flip" size={17} />
            {t('prev')}
          </button>
          <span>
            {all.findIndex((o) => o.id === r.id) + 1} / {all.length}
          </span>
          <button onClick={() => cycle(1)} aria-label={t('next')}>
            {t('next')}
            <ChevronRight className="flip" size={17} />
          </button>
        </div>
        <small>{t('illustrative')}</small>
      </div>
    </motion.aside>
  )
}
