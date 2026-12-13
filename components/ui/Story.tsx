import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Layers3,
  Map as PlanIcon,
  ChevronLeft,
  ChevronRight,
  Globe2,
  MapPin,
  Maximize,
  Minimize,
  Mouse,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react'
import { findTower, roomTypes, levelName, towers } from '@/lib/building'
import { useText } from '@/lib/i18n'
import {
  enterTour,
  currentSpace,
  itinerary,
  goToFloor,
  goToTower,
  home,
  jumpTo,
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
export function Header() {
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
export function Story() {
  const s = useTour(),
    { t, lang } = useText(),
    c = s.chapter
  const a = sceneFloor(s),
    tower = findTower(s.tower)
  if (c === 0)
    return (
      <>
        <section className="hero copy" aria-labelledby="title">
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
        <div className="beacons" aria-label={t('pick')}>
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
      <div key={s.tower + stop.space} aria-live="polite" aria-atomic="true">
        <div className="eyebrow">
          {tower.label[lang]} <i /> {t('floor')} {levelName(a.level)}
        </div>
        <h2>{roomTypes[stop.space].name[lang]}</h2>
      </div>
      <div className="roomActions">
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
function AudioButton() {
  const [on, set] = useState(false),
    context = useRef<AudioContext | null>(null),
    { t } = useText()
  useEffect(
    () => () => {
      void context.current?.close()
    },
    [],
  )
  function change() {
    if (!context.current) {
      const ctx = (context.current = new AudioContext())
      const master = ctx.createGain()
      master.gain.value = 0.045
      master.connect(ctx.destination)
      for (const [i, hz] of [73.416, 110, 146.83, 184.99, 220, 277.18, 329.63].entries()) {
        const tone = ctx.createOscillator(),
          volume = ctx.createGain(),
          lfo = ctx.createOscillator(),
          depth = ctx.createGain()
        tone.frequency.value = hz
        volume.gain.value = 0.21 / (i + 1)
        lfo.frequency.value = 0.038 + i * 0.021
        depth.gain.value = volume.gain.value * 0.9
        lfo.connect(depth).connect(volume.gain)
        tone.connect(volume).connect(master)
        tone.start()
        lfo.start()
      }
    }
    if (on) void context.current.suspend()
    else void context.current.resume()
    set(!on)
  }
  return (
    <button
      aria-label={t(on ? 'soundOn' : 'soundOff')}
      aria-pressed={on}
      onClick={change}
      className="sound"
    >
      <i>
        {[7, 14, 21, 11, 17, 7].map((h, i) => (
          <b key={i} style={{ height: h, animationDelay: i * 0.13 + 's' }} />
        ))}
      </i>
      <span>{t(on ? 'soundOn' : 'soundOff')}</span>
    </button>
  )
}
export function Transport() {
  const s = useTour(),
    { t, lang } = useText()
  const [full, set] = useState(false)
  useEffect(() => {
    const change = () => set(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])
  const steps = [
    t('arrival'),
    ...itinerary(s.tower).map(
      ({ space, level }) => levelName(level) + ' · ' + roomTypes[space].name[lang],
    ),
  ]
  const c = s.chapter,
    last = c === steps.length - 1,
    chevron = last ? 0 : c + 1
  const scrollLabel = t(last ? 'restart' : c ? 'onward' : 'scroll')
  return (
    <div className="transport">
      <button className="scroll" aria-label={scrollLabel} onClick={() => jumpTo(chevron)}>
        {last ? <RotateCcw size={20} /> : <Mouse size={21} />} <span>{scrollLabel}</span>
        {!last && <ArrowDown className="bob" size={14} />}
      </button>
      <nav className="progressNav" aria-label={t('journey')} dir="ltr">
        <button
          aria-label={t('prev')}
          className="chapterArrow"
          onClick={() => jumpTo(c === 0 ? steps.length - 1 : c - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <span className="chapterNumber">0{c + 1}</span>
        <div className="segments">
          {steps.map((key, i) => (
            <button
              className={i <= c ? 'filled' : ''}
              title={key}
              key={key}
              aria-label={key}
              aria-current={i === c ? 'step' : undefined}
              onClick={() => jumpTo(i)}
            >
              <i />
            </button>
          ))}
        </div>
        <span className="endNumber">0{steps.length}</span>
        <button aria-label={t('next')} className="chapterArrow" onClick={() => jumpTo(chevron)}>
          <ChevronRight size={18} />
        </button>
      </nav>
      <div className="audioTools">
        {c !== 0 && (
          <button
            className="circle"
            aria-label={t(s.playing ? 'pause' : 'play')}
            onClick={() => patch({ playing: !s.playing })}
          >
            {s.playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
        )}
        <AudioButton />
        <b />
        <button
          className="fullscreen"
          aria-label={t(full ? 'exitFull' : 'fullscreen')}
          onClick={() => {
            if (full) void document.exitFullscreen()
            else void document.documentElement.requestFullscreen?.()
          }}
        >
          {full ? <Minimize size={19} /> : <Maximize size={19} />}
        </button>
      </div>
    </div>
  )
}
export function ReturnIcon() {
  return <ArrowLeft size={17} className="flip" />
}
