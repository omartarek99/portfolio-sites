import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'
import type { Category, Room, Tower } from './schemas'
import { defaults, readRoute, urlFor, type Route, type Layer } from './urlSync'
import { building, floorDetails, levels, getLevel, opposite, roomTypes } from './building'
import { loadFloor } from './floorLoader'
import { canEnter } from './procedural/floorLayouts'
import type { Pose } from './visits'
export const frame = {
  orbit: null as Pose | null,
  invalidate: () => {},
  progress: 0,
  reveal: 0,
  showTitle: () => {},
  parallax: [0, 0],
  heading: 0,
  pan: null as null | [number, number],
  reset: 0,
  go: (p: number, _seconds = 0) => {
    void _seconds
    const track = document.getElementById('travel')
    if (track) window.scrollTo(0, p * (track.offsetHeight - innerHeight))
  },
}
export type Tier = 'low' | 'medium' | 'high'
type State = Route & {
  ready: boolean
  render: 'standby' | 'loading' | 'webgl' | 'fallback'
  tier: Tier
  auto: boolean
  reduced: boolean
  chapter: number
  title: boolean
  departure: Pose | null
  playing: boolean
  modal: 'search' | 'settings' | 'help' | 'layers' | 'rooms' | 'notes' | null
  filter: Category | null
  hover: string | null
  exterior: boolean
  indexOpen: boolean
  view: boolean
  notice: string
  planRooms: Room[] | null
}
export const useTour = create<State>()(
  subscribeWithSelector((): State => ({
    ...defaults,
    ready: false,
    render: 'standby',
    tier: 'low',
    auto: true,
    reduced: false,
    chapter: 0,
    title: false,
    departure: null,
    playing: false,
    modal: null,
    filter: null,
    hover: null,
    exterior: false,
    indexOpen: false,
    view: false,
    notice: '',
    planRooms: null,
  })),
)
export const state = useTour.getState
export const patch = useTour.setState
export const isInside = (s: Pick<State, 'mode'>) => s.mode === 'floor' || s.mode === 'room'
// Chapter zero is the exterior. The other stops reference the floor data.
export const itinerary = (tower: Tower) => building.journey[tower]
export function chapterAt(tower: Tower, progress: number) {
  const count = itinerary(tower).length
  return progress <= 0 ? 0 : Math.min(count, Math.floor(progress * count) + 1)
}
export const currentSpace = (s: State) => itinerary(s.tower)[s.chapter - 1]
export function sceneFloor(s: State) {
  const level = s.mode === 'cinematic' ? (currentSpace(s)?.level ?? 0) : s.level
  return floorDetails(s.tower, level, s.full)
}
export function jumpTo(chapter: number, fromTower = false) {
  const s = state(),
    count = itinerary(s.tower).length
  const destination = chapter <= 0 ? 0 : (Math.min(chapter, count) - 0.49) / count
  const distance = Math.abs(destination - frame.progress) * count
  const animateEntrance = chapter === 1 && frame.progress === 0
  const seconds =
    fromTower || animateEntrance
      ? 4.45
      : distance <= 1.4 && chapter > 0 && s.chapter > 0
        ? 4.2 * Math.sqrt(distance)
        : 0
  frame.go(destination, seconds)
}
export function enterTour(tower: Tower, chapter = 1) {
  const s = state()
  const fly = chapter === 1 && (s.mode === 'explore' || (s.mode === 'cinematic' && s.chapter === 0))
  const departure = fly && s.mode === 'explore' && !s.reduced ? frame.orbit : null
  void navigate(
    { mode: 'cinematic', tower, chapter: fly ? 0 : chapter, planRooms: null, departure },
    false,
  )
  if (fly && s.mode === 'explore') frame.go(departure ? 0.00035 : 0)
  jumpTo(chapter, fly)
}
export const roomsOf = (s: State) => s.planRooms ?? loadFloor(sceneFloor(s))
export function roomList(s: State) {
  return roomsOf(s).filter(
    (r) => canEnter(r) && (!s.filter || roomTypes[r.typeId].category === s.filter),
  )
}
export function sync(push = false) {
  const s = state()
  const url = location.pathname + urlFor(s)
  if (url === location.pathname + location.search) return
  history[push ? 'pushState' : 'replaceState']({ tour: frame.progress }, '', url)
}
let cancel: () => void = () => {}
function navigate(next: Partial<State>, push = true) {
  cancel()
  const s = state()
  patch({
    playing: false,
    modal: null,
    hover: null,
    view: false,
    room: null,
    filter: null,
    full: false,
    exterior: false,
    departure: null,
    indexOpen: false,
    planRooms:
      (next.level !== undefined && next.level !== s.level) ||
      (next.tower && next.tower !== s.tower) ||
      s.full !== !!next.full
        ? null
        : s.planRooms,
    chapter: next.mode === 'cinematic' ? chapterAt(next.tower ?? s.tower, frame.progress) : s.chapter,
    ...next,
  })
  sync(push)
  return new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(true), s.reduced ? 0 : 1400)
    cancel = () => {
      clearTimeout(timer)
      resolve(false)
    }
  })
}
export function goToTower(tower: Tower) {
  return navigate({ tower, mode: 'explore', level: getLevel(tower, state().level)?.level ?? 0 })
}
export function goToFloor(tower: Tower, level: number, push = true) {
  if (!getLevel(tower, level)) return Promise.resolve(false)
  return navigate({ tower, level, mode: 'floor' }, push)
}
export function goToRoom(id: string, tower = state().tower, level = state().level, push = true) {
  const s = state(),
    same = tower === s.tower && level === s.level,
    full = same && s.full && loadFloor(floorDetails(tower, level, true)).some((r) => r.id === id)
  const room = loadFloor(floorDetails(tower, level, full)).find((r) => r.id === id && canEnter(r))
  if (!room) return Promise.resolve(false)
  return navigate(
    {
      tower,
      level,
      mode: 'room',
      room: id,
      full,
      filter: same && s.filter === roomTypes[room.typeId].category ? s.filter : null,
      layers: s.layers.filter((l) => l !== 'plan'),
      view: room.typeId === 'cafe-planb' || room.typeId === 'cafe-212',
    },
    push,
  )
}
export function switchTower(tower: Tower = opposite(state().tower)) {
  const s = state()
  if (isInside(s)) return goToFloor(tower, s.level)
  if (s.mode === 'cinematic') {
    if (s.chapter === 0) return enterTour(tower)
    if (tower !== s.tower) {
      patch({ tower, chapter: chapterAt(tower, frame.progress), planRooms: null })
      frame.go(frame.progress)
    }
    return
  }
  return goToTower(tower)
}
export function back() {
  const s = state()
  if (s.modal) {
    patch({ modal: null })
    return
  }
  if (s.mode === 'cinematic') return home()
  if (s.mode === 'room') return navigate({ mode: 'floor', full: s.full, filter: s.filter }, false)
  if (s.mode === 'floor') return navigate({ mode: 'explore', planRooms: null }, false)
  return navigate({ mode: 'cinematic', planRooms: null }, false)
}
export function home(p = 0) {
  void navigate({ mode: 'cinematic', planRooms: null }, false)
  frame.go(p)
}
export function restore() {
  const route = readRoute(location.search)
  patch({
    ...route,
    departure: null,
    exterior: false,
    chapter: chapterAt(route.tower, frame.progress),
    modal: null,
    filter: null,
    view: false,
    planRooms: null,
    playing: false,
    hover: null,
    ready: true,
  })
}
export function changeLevel(dir: number) {
  const s = state(),
    all = levels[s.tower],
    f = sceneFloor(s)
  const pos = all.findIndex((l) => l.level === f.level)
  const level = all[Math.min(all.length - 1, Math.max(0, pos + dir))].level
  return goToFloor(s.tower, level, s.mode !== 'floor')
}
export function cycle(dir: number) {
  const s = state(),
    rooms = roomList(s)
  const pos = rooms.findIndex((r) => r.id === (s.room ?? s.hover))
  const target =
    rooms[(pos < 0 ? (dir === 1 ? 0 : rooms.length - 1) : pos + dir + rooms.length) % rooms.length]
  if (!target) return
  if (s.mode === 'room') void goToRoom(target.id, s.tower, s.level, false)
  else patch({ hover: target.id })
}
export function layer(key: Layer) {
  const s = state()
  patch({ layers: s.layers.includes(key) ? s.layers.filter((l) => l !== key) : [...s.layers, key] })
  sync()
}
export function onKey(e: KeyboardEvent) {
  const s = state(),
    key = e.key.toLowerCase()
  if (document.querySelector('.photoViewer[open]')) return
  if (s.mode === 'cinematic' && document.documentElement.dataset.gallery === 'true') {
    if (key === 'escape') home()
    return
  }
  if ((e.metaKey || e.ctrlKey) && key === 'k') {
    e.preventDefault()
    patch({ modal: 'search', playing: false })
    return
  }
  if (e.metaKey || e.ctrlKey || e.altKey || s.modal) return
  if (key === 'escape') {
    void back()
    return
  }
  if (e.target instanceof HTMLInputElement) return
  if (key === '?') {
    patch({ modal: 'help' })
    return
  }
  if (key === 't') {
    switchTower()
    return
  }
  if (key === 'p' || key === 'l') {
    if (!isInside(s)) void goToFloor(s.tower, sceneFloor(s).level)
    layer(key === 'p' ? 'plan' : 'labels')
    return
  }
  if (
    s.mode === 'cinematic' &&
    (['arrowright', 'arrowleft', 'arrowup', 'arrowdown', 'pagedown', 'pageup'].includes(key) ||
      (key === ' ' && !(e.target as Element)?.closest('button,a')))
  ) {
    e.preventDefault()
    if (s.chapter === itinerary(s.tower).length && ['arrowdown', 'pagedown', ' '].includes(key)) {
      document.getElementById('marina')?.scrollIntoView({ behavior: s.reduced ? 'instant' : 'smooth' })
      return
    }
    const forward = ['arrowright', 'arrowdown', 'pagedown', ' '].includes(key)
    if (forward && !s.chapter && !s.title) frame.showTitle()
    else if (!forward && s.chapter === 1) frame.showTitle()
    else jumpTo(s.chapter + (forward ? 1 : -1))
    return
  }
  if (key === 'arrowup' || key === 'arrowdown') {
    e.preventDefault()
    void changeLevel(key === 'arrowup' ? 1 : -1)
  }
  if ((key === 'arrowleft' || key === 'arrowright') && isInside(s)) {
    e.preventDefault()
    cycle(key === 'arrowright' ? 1 : -1)
  }
  if (key === 'enter' && !(e.target as Element)?.closest('button,a')) {
    if (s.hover && isInside(s)) void goToRoom(s.hover)
    else if (s.mode !== 'room') void goToFloor(s.tower, sceneFloor(s).level)
  }
}
