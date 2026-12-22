'use client'

import { useEffect } from 'react'

/**
 * One wheel or swipe step in the work deck moves exactly one site: the page glides to the next
 * card instead of scrolling freely. Outside the deck (before the first card, after the last)
 * scrolling is untouched. Trackpad momentum is absorbed while a card is gliding in.
 */
export function WorkSnap({ listId }: { listId: string }) {
  useEffect(() => {
    const list = document.getElementById(listId)
    if (!list) return
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches
    let lockUntil = 0
    let touchY = 0

    // The scroll position at which each card has settled in its sticky place.
    const stops = () => {
      const cards = [...list.children] as HTMLElement[]
      const top = list.getBoundingClientRect().top + scrollY
      // Every card but the last has the same height and gap, so the first one gives the step.
      const step = cards[0]!.offsetHeight + parseFloat(getComputedStyle(cards[0]!).marginBottom)
      return cards.map((card, i) => Math.round(top + i * step - parseFloat(getComputedStyle(card).top)))
    }

    /** Moves one card in `dir` (1 or -1). Returns false when the move leaves the deck. */
    const go = (dir: number) => {
      const s = stops()
      const y = scrollY
      if (y < s[0]! - 2 || y > s[s.length - 1]! + 2) return false
      let at = 0
      s.forEach((stop, i) => y >= stop - 2 && (at = i))
      // Between two stops going up: the current card is the one to settle back on.
      const next = dir < 0 && y > s[at]! + 2 ? at : at + dir
      if (next < 0 || next >= s.length) return false
      scrollTo({ top: s[next], behavior: smooth ? 'smooth' : 'instant' })
      lockUntil = performance.now() + 1500 // released early by scrollend, once the glide lands
      return true
    }

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return
      const now = performance.now()
      const s = stops()
      const inDeck = scrollY >= s[0]! - 2 && scrollY <= s[s.length - 1]! + 2
      if (now < lockUntil && inDeck) {
        e.preventDefault()
        lockUntil = Math.max(lockUntil, now + 150) // keep swallowing momentum until it dies down
        return
      }
      if (go(Math.sign(e.deltaY))) e.preventDefault()
    }
    const onScrollEnd = () => {
      lockUntil = Math.min(lockUntil, performance.now() + 150)
    }
    const onTouchStart = (e: TouchEvent) => (touchY = e.touches[0]!.clientY)
    const onTouchEnd = (e: TouchEvent) => {
      const dy = touchY - e.changedTouches[0]!.clientY
      if (Math.abs(dy) > 30) go(Math.sign(dy))
    }

    addEventListener('wheel', onWheel, { passive: false })
    addEventListener('scrollend', onScrollEnd)
    addEventListener('touchstart', onTouchStart, { passive: true })
    addEventListener('touchend', onTouchEnd, { passive: true })
    return () => {
      removeEventListener('wheel', onWheel)
      removeEventListener('scrollend', onScrollEnd)
      removeEventListener('touchstart', onTouchStart)
      removeEventListener('touchend', onTouchEnd)
    }
  }, [listId])
  return null
}
