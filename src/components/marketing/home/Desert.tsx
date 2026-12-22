'use client'

import { useEffect, useRef } from 'react'

/**
 * The "Purple Desert" backdrop of the hero and the closing scene: a short looping video (from
 * getlayers.ai, re-encoded in public/home) over its own still, so nothing flashes while it loads.
 * Portrait screens get a centre crop at full sharpness and about 40% fewer bytes, since a phone
 * only ever shows that middle strip. The video plays only while it is on screen, so the two
 * scenes never decode at once, and each one downloads only when it first scrolls into view. Light mode brightens it and lays a pale wash on top (--vz-d-* in
 * globals.css). Under reduced motion the video is hidden and only the still shows.
 */
export function Desert() {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => {})
      else video.pause()
    })
    observer.observe(video)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="vz-desert absolute inset-0 bg-[url(/home/desert.webp)] bg-cover bg-center portrait:bg-[url(/home/desert-portrait.webp)]">
      <video
        ref={ref}
        className="vz-desert-video size-full object-cover"
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
        tabIndex={-1}
      >
        <source src="/home/desert-portrait.webm" type="video/webm" media="(orientation: portrait)" />
        <source src="/home/desert-portrait.mp4" type="video/mp4" media="(orientation: portrait)" />
        <source src="/home/desert.webm" type="video/webm" />
        <source src="/home/desert.mp4" type="video/mp4" />
      </video>
      <div className="vz-desert-wash absolute inset-0" />
    </div>
  )
}
