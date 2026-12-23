'use client'

import { useEffect, useRef } from 'react'

/** A paragraph whose lines slide in from the side, skewed, one after another, when it scrolls into view. */
export function SlideParagraph({ text, className = 'mt-4' }: { text: string; className?: string }) {
  const paragraphRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const paragraph = paragraphRef.current
    if (!paragraph || !('IntersectionObserver' in window)) return

    if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return

    let split: { revert: () => void } | undefined
    let gone = false
    // The animation library is fetched only when the paragraph is about to be seen.
    const observer = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      const [{ gsap }, { SplitText }] = await Promise.all([import('gsap'), import('gsap/SplitText')])
      if (gone) return
      gsap.registerPlugin(SplitText)
      split = SplitText.create(paragraph, {
        type: 'lines',
        aria: 'none',
        mask: 'lines',
        tag: 'span',
        autoSplit: true,
        onSplit: ({ lines }) =>
          gsap.from(lines, {
            stagger: 0.05,
            duration: 0.7,
            ease: 'power2',
            y: 0,
            x: '100%',
            opacity: 0,
            skewX: -45,
          }),
      })
    }, { threshold: 0.2 })
    observer.observe(paragraph)

    return () => {
      gone = true
      observer.disconnect()
      split?.revert()
    }
  }, [text])

  return <p ref={paragraphRef} className={`large-animation-0 text-pretty text-fg/70 ${className}`}>{text}</p>
}
