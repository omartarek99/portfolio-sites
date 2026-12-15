'use client'

import { useState } from 'react'
import { isVideoFile } from '@/lib/uploads'

/** One showcase file: a picture, or a video with controls. */
export function ShowcaseFile({ src, className }: { src: string; className: string }) {
  return isVideoFile(src) ? (
    <video src={src} controls playsInline preload="metadata" className={`${className} bg-black`} />
  ) : (
    <img src={src} alt="" width={1440} height={900} draggable={false} loading="lazy" className={className} />
  )
}

/**
 * The pictures and videos of a piece of work added from the dashboard: the chosen one large, the
 * rest as small thumbnails to switch to. A single file shows on its own.
 */
/** `label` is the thumbnails' name with `{n}` for the file number, e.g. "File {n}". */
export function ShowcaseMedia({ files, label }: { files: string[]; label: string }) {
  const [shown, setShown] = useState(0)
  const current = files[shown] ?? files[0]!
  return (
    <div>
      <ShowcaseFile key={current} src={current} className="block aspect-[16/10] w-full object-cover" />
      {files.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-6 pt-4 md:px-8">
          {files.map((file, i) => (
            <button
              key={file}
              type="button"
              onClick={() => setShown(i)}
              aria-label={label.replace('{n}', String(i + 1))}
              aria-pressed={i === shown}
              className={`relative h-12 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                i === shown ? 'border-fg' : 'border-transparent opacity-60 hover:opacity-100'
              }`}
            >
              {isVideoFile(file) ? (
                <span className="flex h-full w-full items-center justify-center bg-black text-xs text-white">
                  ▶
                </span>
              ) : (
                <img src={file} alt="" loading="lazy" className="h-full w-full object-cover" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
