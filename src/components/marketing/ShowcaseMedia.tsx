'use client'

import { useState } from 'react'
import { fileKind } from '@/lib/uploads'

/** Microsoft's free viewer shows a public PowerPoint file in the page (uploads are public Blob URLs). */
const officeViewer = (src: string) =>
  `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(src)}`

const docLabel = { pdf: 'PDF', slides: 'PPT' } as const

/**
 * One showcase file: a picture, a video with controls, or a PDF or PowerPoint in a viewer.
 * `compact` (the dashboard list) shows a document as a labelled tile instead of loading its viewer.
 */
export function ShowcaseFile({
  src,
  className,
  compact,
}: {
  src: string
  className: string
  compact?: boolean
}) {
  const kind = fileKind(src)
  if (kind === 'video')
    return <video src={src} controls playsInline preload="metadata" className={`${className} bg-black`} />
  if (kind === 'image')
    return (
      <img
        src={src}
        alt=""
        width={1440}
        height={900}
        draggable={false}
        loading="lazy"
        className={className}
      />
    )
  if (compact)
    return (
      <a
        href={src}
        target="_blank"
        rel="noopener noreferrer"
        className={`${className} bg-fg/5 text-fg/70 flex items-center justify-center text-2xl font-semibold tracking-wide`}
      >
        {docLabel[kind]}
      </a>
    )
  return (
    <iframe
      src={kind === 'pdf' ? src : officeViewer(src)}
      title={docLabel[kind]}
      loading="lazy"
      className={`${className} bg-white`}
    />
  )
}

/**
 * The files of a piece of work added from the dashboard: the chosen one large, the rest as small
 * thumbnails to switch to. A single file shows on its own.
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
          {files.map((file, i) => {
            const kind = fileKind(file)
            return (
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
                {kind === 'image' ? (
                  <img src={file} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-black text-xs font-semibold text-white">
                    {kind === 'video' ? '▶' : docLabel[kind]}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
