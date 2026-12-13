import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronRight, Keyboard, Search, Settings2, X } from 'lucide-react'
import { motion } from 'framer-motion'
import { building, findTower, levelName, roomTypes } from '@/lib/building'
import { useText } from '@/lib/i18n'
import { goToFloor, goToRoom, patch, roomList, sceneFloor, useTour } from '@/lib/store'
import { notesFor } from '@/lib/procedural/floorLayouts'
import { search, type Result } from '@/lib/search'
import { selectTier } from '@/lib/quality'
import { LayersPanel, Legend } from './Explorer'
import { rise } from './Story'

function Find() {
  const { t, lang } = useText(),
    [q, set] = useState(''),
    [cursor, move] = useState(0)
  const results = search(q)
  const open = (r: Result) => {
    if (!r) return
    if (r.id) void goToRoom(r.id, r.tower, r.level)
    else void goToFloor(r.tower, r.level)
  }
  return (
    <>
      <label className="input">
        <Search size={19} />
        <input
          autoFocus
          aria-label={t('query')}
          value={q}
          placeholder={t('query')}
          onChange={(e) => {
            set(e.target.value)
            move(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') open(results[cursor])
            if (['ArrowUp', 'ArrowDown'].includes(e.key) && results.length) {
              e.preventDefault()
              const n = (cursor + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length
              move(n)
              document.getElementById('result' + n)?.scrollIntoView({ block: 'nearest' })
            }
          }}
        />
        <kbd>Esc</kbd>
      </label>
      {!q && <div className="sectionLabel">{t('featured')}</div>}
      {!results.length && <p>{t('noResults')}</p>}
      <div className="results">
        {results.map((r, i) => (
          <button
            key={r.id ?? r.tower + r.level}
            className={i === cursor ? 'active' : ''}
            id={'result' + i}
            onClick={() => open(r)}
          >
            <i style={{ background: r.color }} />
            <span>{r.title[lang]}</span>
            <small>
              {findTower(r.tower).label[lang]} · {levelName(r.level)}
            </small>
            <ArrowUpRight size={15} />
          </button>
        ))}
      </div>
    </>
  )
}
function Settings() {
  const s = useTour(),
    { lang, t } = useText()
  return (
    <>
      <div className="sectionLabel">
        <Settings2 size={16} />
        {t('quality')}
      </div>
      <div className="choices">
        {(['auto', 'low', 'medium', 'high'] as const).map((q) => (
          <button
            key={q}
            aria-pressed={s.auto ? q === 'auto' : s.tier === q}
            onClick={() => selectTier(q)}
          >
            {t(q)}
          </button>
        ))}
      </div>
      <label className="setting">
        {t('reduced')}
        <input type="checkbox" checked={s.reduced} onChange={() => patch({ reduced: !s.reduced })} />
      </label>
      <button className="setting" onClick={() => patch({ modal: 'help' })}>
        {t('help')}
        <Keyboard size={18} />
      </button>
      <p>
        {building.name[lang]} · {t('location')}
      </p>
      <p>
        {t('disclaimer')} {building.verified ? '' : t('preview')}{' '}
        <a
          href={'https://maps.google.com/?q=' + building.location.lat + ',' + building.location.lng}
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          {t('visit')}
        </a>
        {' · '}
        <a href="https://polyhaven.com/" rel="noopener noreferrer" target="_blank" className="underline">
          {t('credits')}
        </a>
      </p>
    </>
  )
}
function Shortcuts() {
  const { t } = useText()
  return (
    <>
      {(
        [
          ['↑ ↓', 'move'],
          ['← →', 'cycle'],
          ['Enter', 'zoom'],
          ['Esc', 'back'],
          ['T', 'switch'],
          ['P', 'plan'],
          ['L', 'labels'],
          ['Ctrl / ⌘ K', 'search'],
          ['?', 'help'],
        ] as const
      ).map(([key, id]) => (
        <div className="setting" key={id}>
          {t(id)}
          <kbd>{key}</kbd>
        </div>
      ))}
    </>
  )
}
export default function Dialogs() {
  const ref = useRef<HTMLDialogElement>(null)
  const s = useTour(),
    { t, lang } = useText(),
    kind = s.modal!
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLInputElement>('input[type=text],input:not([type])')?.focus()
    return () => el.close()
  }, [])
  const close = () => patch({ modal: null })
  return (
    <dialog
      ref={ref}
      className="popup glass"
      aria-labelledby="dialogTitle"
      onCancel={close}
      data-lenis-prevent
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <motion.div {...rise} key={kind}>
        <div>
          <div className="row">
            <h2 id="dialogTitle">{t(kind)}</h2>
            <button onClick={close} aria-label={t('close')}>
              <X size={20} />
            </button>
          </div>
          {kind === 'search' && <Find />}
          {kind === 'settings' && <Settings />}
          {kind === 'help' && <Shortcuts />}
          {kind === 'layers' && (
            <>
              <LayersPanel />
              <Legend />
              {s.layers.includes('notes') && (
                <button className="setting" onClick={() => patch({ modal: 'notes' })}>
                  {t('notes')}
                  <ChevronRight className="flip" size={16} />
                </button>
              )}
            </>
          )}
          {kind === 'notes' && (
            <>
              <p>{t('notesIntro')}</p>
              {notesFor(sceneFloor(s)).map((n) => (
                <div key={n.id} className="noteText">
                  <i className={n.sentiment} />
                  <div>
                    {n.text[lang]}
                    <small>
                      {t('reviewed')} · {n.lastReviewed}
                    </small>
                  </div>
                </div>
              ))}
            </>
          )}
          {kind === 'rooms' && (
            <div className="results">
              {roomList(s).map((r) => (
                <button key={r.id} onClick={() => goToRoom(r.id)}>
                  <i style={{ background: roomTypes[r.typeId].color }} />
                  <span>{r.name[lang]}</span>
                  <small>
                    {r.area_m2} {t('sqm')}
                  </small>
                  <ChevronRight className="flip" size={16} />
                </button>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </dialog>
  )
}
