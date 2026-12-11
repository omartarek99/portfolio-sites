'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** Re-fetches the server page while the tab is visible, so new messages and milestone moves show up on their own. */
export function AutoRefresh({ seconds = 8 }: { seconds?: number }) {
  const router = useRouter()
  useEffect(() => {
    const tick = () => document.visibilityState === 'visible' && router.refresh()
    const timer = setInterval(tick, seconds * 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [router, seconds])
  return null
}
