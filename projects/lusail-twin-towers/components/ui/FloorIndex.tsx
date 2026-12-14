import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Coffee,
  BriefcaseBusiness,
  ShoppingBag,
} from 'lucide-react'
import { goToFloor, isInside, sceneFloor, useTour } from '@/lib/store'
import { categories, levelName, levels } from '@/lib/building'
import { useText } from '@/lib/i18n'

export default function FloorIndex() {
  const s = useTour(),
    { lang, t } = useText()
  const current = sceneFloor(s),
    [basement, set] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const items = levels[s.tower]
    .filter((f) => f.level >= 0 || basement || current.level < 0)
    .slice()
    .reverse()
  useLayoutEffect(() => {
    const node = ref.current,
      button = node?.querySelector<HTMLButtonElement>('[data-current=true]')
    if (!node || !button) return
    const place = () => {
      if (node.clientWidth > node.clientHeight)
        node.scrollLeft = button.offsetLeft + button.clientWidth / 2 - node.clientWidth / 2
      else node.scrollTop = button.offsetTop + button.clientHeight / 2 - node.clientHeight / 2
    }
    place()
    const resize = new ResizeObserver(place)
    resize.observe(node)
    return () => resize.disconnect()
  }, [s.tower, current.level, basement])
  const scroll = (k: number) =>
    ref.current?.scrollBy({ top: k * 200, left: k * 180, behavior: s.reduced ? 'instant' : 'smooth' })
  return (
    <nav className="index glass" aria-label={t('floors')} data-lenis-prevent>
      <button aria-label={t('prev')} onClick={() => scroll(-1)} className="railArrow">
        <ChevronUp size={16} />
      </button>
      <div
        className="rail"
        ref={ref}
        onWheel={(e) => {
          if (
            e.currentTarget.clientWidth > e.currentTarget.clientHeight &&
            Math.abs(e.deltaY) > Math.abs(e.deltaX)
          )
            e.currentTarget.scrollLeft += e.deltaY
        }}
        dir="ltr"
        onKeyDown={(e) => {
          if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
          e.stopPropagation()
          e.preventDefault()
          const steps = Array.from(
            ref.current!.querySelectorAll<HTMLButtonElement>('button[data-level]'),
          )
          const next =
            steps[
              steps.indexOf(document.activeElement as HTMLButtonElement) + (e.key === 'ArrowUp' ? -1 : 1)
            ]
          next?.focus({ preventScroll: true })
          next?.click()
        }}
      >
        {items.map((f) => {
          const selected = f.level === current.level && isInside(s),
            focus = f.id === s.hover
          const Icon =
            f.category === 'cafe'
              ? Coffee
              : f.tenantId
                ? BriefcaseBusiness
                : f.level <= 1 && f.level >= 0
                  ? ShoppingBag
                  : null
          const color = categories.find((c) => c.category === f.category)!.color
          return (
            <button
              key={f.id}
              data-level={f.level}
              data-current={f.level === current.level}
              aria-current={selected ? 'page' : undefined}
              aria-label={t('floor') + ' ' + levelName(f.level) + ' · ' + f.label[lang]}
              title={f.label[lang]}
              className={focus ? 'highlight' : ''}
              onClick={() => goToFloor(f.tower, f.level)}
            >
              {Icon ? <Icon size={14} style={{ color }} /> : <i style={{ background: color }} />}
              <span>{levelName(f.level)}</span>
            </button>
          )
        })}
        <button
          title={t('basements')}
          aria-label={t('basements')}
          onClick={() => {
            if (current.level < 0) void goToFloor(s.tower, 0)
            set(!basement)
          }}
        >
          {basement ? <ArrowUp size={12} /> : <ArrowDown size={12} />} B
        </button>
      </div>
      <button aria-label={t('next')} onClick={() => scroll(1)} className="railArrow">
        <ChevronDown size={16} />
      </button>
    </nav>
  )
}
