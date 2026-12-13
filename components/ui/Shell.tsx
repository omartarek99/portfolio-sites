'use client'
import { useEffect, useState, Component, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { MotionConfig } from 'framer-motion'
import {
  currentSpace,
  isInside,
  onKey,
  patch,
  restore,
  sceneFloor,
  state,
  useTour,
  frame,
} from '@/lib/store'
import { prefetch, loadFloor } from '@/lib/floorLoader'
import { useText } from '@/lib/i18n'

import assets from '@/data/assets.json'
import { Header, Story, Transport } from './Story'
import Explorer from './Explorer'
import Dialogs from './Dialogs'

const Experience = dynamic(() => import('../canvas/Experience'), { ssr: false })
class Boundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  componentDidCatch() {
    patch({ render: 'fallback' })
  }
  render() {
    return this.state.error ? null : this.props.children
  }
}
export default function Shell() {
  const s = useTour(),
    { lang, t } = useText()
  const [gpu, setGpu] = useState(false)
  const [tourReady, setTourReady] = useState(false)
  const floor = sceneFloor(s),
    inside = isInside(s),
    cinema = s.mode === 'cinematic',
    fallback = s.render === 'fallback'
  const hero = cinema && s.chapter === 0
  const walk = cinema && !hero
  const sceneKey = walk ? s.tower + currentSpace(s).space : s.mode
  useEffect(() => {
    history.scrollRestoration = 'manual'
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const changed = () => patch({ reduced: media.matches })
    changed()
    restore()
    window.addEventListener('popstate', restore)
    window.addEventListener('keydown', onKey)
    media.addEventListener('change', changed)
    return () => {
      window.removeEventListener('popstate', restore)
      window.removeEventListener('keydown', onKey)
      media.removeEventListener('change', changed)
    }
  }, [])
  // Keep the initial frame entirely in HTML until a visitor requests the 3D scene.
  useEffect(() => {
    if (!s.ready || s.render !== 'standby') return
    const request = () => {
      if (state().render !== 'standby') return
      patch({ render: 'loading' })
      const test = document.createElement('canvas')
      try {
        const context = test.getContext('webgl2')
        if (!context) return patch({ render: 'fallback' })
        context.getExtension('WEBGL_lose_context')?.loseContext()
        setGpu(true)
      } catch {
        patch({ render: 'fallback' })
      }
    }
    if (!hero || s.playing || scrollY > 0) {
      request()
      return
    }
    const warm = setTimeout(() => void import('../canvas/Experience'), 600)
    window.addEventListener('scroll', request, { passive: true, once: true })
    return () => {
      clearTimeout(warm)
      window.removeEventListener('scroll', request)
    }
  }, [hero, s.playing, s.ready, s.render])
  useEffect(() => {
    if (!s.ready) return
    let live = true,
      cleanup: (() => void) | undefined
    import('@/lib/scrollTimeline').then(({ timeline }) => {
      if (live) {
        cleanup = timeline(s.reduced)
        setTourReady(true)
      }
    })
    return () => {
      live = false
      cleanup?.()
    }
  }, [s.ready, s.reduced])
  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.lang = lang
  }, [lang])
  useEffect(() => {
    let raf = 0
    const move = (e: PointerEvent) => {
      if (
        e.pointerType !== 'mouse' ||
        state().reduced ||
        state().chapter !== 0 ||
        state().mode !== 'cinematic'
      )
        return
      frame.parallax = [e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5]
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        document.documentElement.style.setProperty('--dx', frame.parallax[0] * 9 + 'px')
        document.documentElement.style.setProperty('--dy', frame.parallax[1] * 7 + 'px')
      })
    }
    window.addEventListener('pointermove', move)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', move)
    }
  }, [])
  const level = floor.level,
    layoutId = floor.layoutId,
    tower = floor.tower
  useEffect(() => {
    const f = sceneFloor(state())
    prefetch(f)
    const url = f.plan ?? '/plans/' + tower + '-' + level + '.svg'
    if (!(assets as string[]).includes(url)) return
    const abort = new AbortController()
    Promise.all([import('@/lib/planParser'), fetch(url, { signal: abort.signal }).then((r) => r.text())])
      .then(([parser, xml]) => {
        if (!abort.signal.aborted) patch({ planRooms: parser.overridePolygons(xml, loadFloor(f)) })
      })
      .catch((e) => {
        if (!abort.signal.aborted) console.warn('Unable to read the plan', e)
      })
    return () => abort.abort()
  }, [level, tower, layoutId])
  useEffect(() => {
    if (!s.view || s.reduced) return
    const timeout = setTimeout(() => patch({ view: false }), 5300)
    return () => clearTimeout(timeout)
  }, [s.view, s.room, s.reduced])
  const studio = (inside && !s.view) || s.mode === 'explore'
  return (
    <MotionConfig reducedMotion={s.reduced ? 'always' : 'never'}>
      <div id="travel" />
      <main
        className={[
          'viewport',
          hero ? 'heroMode' : walk ? 'walking' : '',
          studio ? 'studio' : '',
          inside ? 'inside' : '',
          s.reduced ? 'reduced' : '',
          fallback ? 'fallback' : '',
          s.view ? 'vista' : '',
        ].join(' ')}
        data-mode={s.mode}
        data-render={s.render}
        data-tour-ready={tourReady}
        data-chapter={s.chapter}
        data-space={walk ? currentSpace(s).space : undefined}
        data-tower={s.tower}
      >
        <div className="desk" aria-hidden />
        {gpu && !fallback && (
          <Boundary>
            <Experience />
          </Boundary>
        )}
        {(hero || (s.view && fallback)) && <div className="cinemaCover" aria-hidden />}
        {walk && s.render !== 'webgl' && (
          <div
            className="roomStill"
            style={{ backgroundImage: 'url(/rooms/' + s.tower + '-' + currentSpace(s).space + '.webp)' }}
            aria-hidden
          />
        )}
        <div className="veil" aria-hidden />
        {!hero && <div key={sceneKey} className="cut" aria-hidden />}
        <Header />
        {cinema && <Story />}
        {!cinema && <Explorer />}
        {cinema && <Transport />}
        {(s.render === 'loading' || s.render === 'standby') && !cinema && (
          <div className="loader" role="status">
            <i />
            {t('loading')}
          </div>
        )}
        {s.notice && (
          <div className="notice" role="status">
            {s.notice === 'copied' ? t('copied') : t('qualityDown')}
          </div>
        )}
        {s.modal && <Dialogs />}
      </main>
    </MotionConfig>
  )
}
