import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowDown,
  ArrowRight,
  Layers3,
  Map as PlanIcon,
  Globe2,
  MapPin,
  Maximize,
  Minimize,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { findTower, roomTypes, levelName, towers } from '@/lib/building'
import { useText } from '@/lib/i18n'
import {
  enterTour,
  frame,
  currentSpace,
  itinerary,
  goToFloor,
  goToTower,
  home,
  patch,
  sceneFloor,
  switchTower,
  sync,
  useTour,
} from '@/lib/store'
import Mark from './Mark'

export const rise = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring' as const, stiffness: 186, damping: 23 },
}
export function TowerSwitch() {
  const s = useTour(),
    { lang, t } = useText()
  return (
    <nav aria-label={t('tower')} className="switch">
      <button
        className="overview"
        aria-pressed={s.mode === 'cinematic' && s.chapter === 0}
        onClick={() => home()}
      >
        {t('overview')}
      </button>
      {towers.map((a) => (
        <button
          key={a.id}
          aria-pressed={s.tower === a.id && (s.mode !== 'cinematic' || s.chapter > 0)}
          onClick={() => switchTower(a.id)}
        >
          {a.label[lang]}
        </button>
      ))}
    </nav>
  )
}
function TourTools() {
  const { t } = useText()
  const { chapter, playing } = useTour()
  const [full, setFull] = useState(false)
  useEffect(() => {
    const change = () => setFull(!!document.fullscreenElement)
    change()
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  return (
    <>
      {chapter > 0 && (
        <button
          className="tourToggle"
          aria-label={t(playing ? 'pause' : 'play')}
          title={t(playing ? 'pause' : 'play')}
          onClick={() => patch({ playing: !playing })}
        >
          {playing ? <Pause /> : <Play />}
        </button>
      )}
      <button
        className="fullscreen"
        aria-label={t(full ? 'exitFull' : 'fullscreen')}
        title={t(full ? 'exitFull' : 'fullscreen')}
        onClick={() => {
          if (full) void document.exitFullscreen()
          else void document.documentElement.requestFullscreen?.()
        }}
      >
        {full ? <Minimize /> : <Maximize />}
      </button>
    </>
  )
}
export function Header() {
  const cinema = useTour((s) => s.mode === 'cinematic')
  const { lang, t } = useText()
  return (
    <header className="top">
      <button className="brand" title={t('name')} onClick={() => home()} dir="ltr">
        <Mark />
        <span>
          LUSAIL <small>TWIN TOWERS</small>
        </span>
      </button>
      <TowerSwitch />
      <div className="tools">
        {cinema && <TourTools />}
        <button
          aria-label={t('search')}
          title={t('search') + '  Ctrl K'}
          onClick={() => patch({ modal: 'search', playing: false })}
        >
          <Search />
        </button>
        <button
          aria-label={t('settings')}
          title={t('settings')}
          onClick={() => patch({ modal: 'settings', playing: false })}
        >
          <SlidersHorizontal />
        </button>
        <b />
        <button
          className="lang"
          aria-label={(lang === 'ar' ? 'عربي' : 'EN') + ' / ' + t('language')}
          title={t('language')}
          onClick={() => {
            patch({ lang: lang === 'ar' ? 'en' : 'ar' })
            sync()
          }}
        >
          <Globe2 />
          <span>{lang === 'ar' ? 'عربي' : 'EN'}</span>
        </button>
      </div>
    </header>
  )
}
function TowerFacts() {
  const { t } = useText()
  const tower = useTour((s) => s.tower)
  const config = findTower(tower)
  return (
    <dl className="towerFacts">
      <div>
        <dt>{t('upperFloors')}</dt>
        <dd>{config.aboveGroundFloors}</dd>
      </div>
      <div>
        <dt>{t('basements')}</dt>
        <dd>{config.basementLevels}</dd>
      </div>
      <div>
        <dt>{t('tourStops')}</dt>
        <dd>{itinerary(tower).length}</dd>
      </div>
    </dl>
  )
}
export function Story() {
  const s = useTour(),
    { t, lang } = useText(),
    c = s.chapter
  const a = sceneFloor(s),
    tower = findTower(s.tower)
  if (c === 0)
    return (
      <>
        {!s.title && (
          <button className="revealTitle" onClick={() => frame.showTitle()}>
            <span>{t('scrollToExplore')}</span>
            <ArrowDown aria-hidden size={21} />
          </button>
        )}
        <section className="hero copy" aria-labelledby="title" hidden={!s.title}>
          <div className="eyebrow">
            <MapPin size={16} strokeWidth={1.6} />
            {t('place')}
          </div>
          <h1 id="title">
            {t('hero')}
            <em>{t('twinsTitle')}</em>
          </h1>
          <p>{t('subtitle')}</p>
          <div className="actions">
            <button className="primary" onClick={() => enterTour(s.tower)}>
              {t('explore')} <ArrowRight className="flip" size={20} />
            </button>
            <button className="tour" onClick={() => patch({ playing: !s.playing })}>
              <i>
                {s.playing ? (
                  <Pause size={15} fill="currentColor" />
                ) : (
                  <Play size={14} fill="currentColor" />
                )}
              </i>
              {t(s.playing ? 'pause' : 'play')}
            </button>
          </div>
        </section>
        <div className="beacons" aria-label={t('pick')} hidden={!s.title}>
          {towers.map((v) => (
            <button
              key={v.id}
              className={'beacon ' + v.id}
              aria-label={v.label[lang] + ' · ' + t('explore')}
              onClick={() => enterTour(v.id)}
            >
              <span>{v.id}</span>
              <i />
            </button>
          ))}
        </div>
      </>
    )
  const stop = currentSpace(s)
  return (
    <section className="roomCaption">
      {c === 1 && (
        <div className="towerArrival">
          <div className="eyebrow">
            <MapPin size={15} />
            {t('marina')}
          </div>
          <h2>{tower.label[lang]}</h2>
          <TowerFacts />
        </div>
      )}
      <div className="roomName" key={s.tower + stop.space} aria-live="polite" aria-atomic="true">
        <div className="eyebrow">
          {tower.label[lang]} <i /> {t('floor')} {levelName(a.level)}
        </div>
        <h2>{roomTypes[stop.space].name[lang]}</h2>
        {c === 1 && (s.reduced || s.render === 'fallback') && <TowerFacts />}
      </div>
      <div className="roomActions">
        {c === itinerary(s.tower).length && (
          <button
            className="toGallery"
            onClick={() => {
              patch({ playing: false })
              document
                .getElementById('marina')
                ?.scrollIntoView({ behavior: s.reduced ? 'instant' : 'smooth' })
            }}
          >
            {lang === 'ar' ? 'الصور' : 'Photos'}
            <ArrowDown size={16} />
          </button>
        )}
        <button onClick={() => goToFloor(s.tower, a.level)}>
          <PlanIcon size={16} />
          {t('exploreFloor')}
        </button>
        <button onClick={() => goToTower(s.tower)}>
          <Layers3 size={16} />
          {t('browseFloors')}
        </button>
      </div>
    </section>
  )
}
export function ReturnIcon() {
  return <ArrowLeft size={17} className="flip" />
}
