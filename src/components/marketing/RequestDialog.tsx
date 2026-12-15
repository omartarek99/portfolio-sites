'use client'

import { Send, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { btn } from './site'

/** "Request your project" under a service's examples: opens a window with the request form (children). */
export function RequestDialog({
  label,
  title,
  close,
  children,
}: {
  label: string
  title: string
  close: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  // The native dialog handles focus, Escape and the backdrop; this keeps React's state in step with it.
  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${btn.primary} px-6 py-3 text-base`}>
        <Send className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-label={title}
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === event.currentTarget && setOpen(false)}
        className="bg-vz-bg text-fg border-fg/15 m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border p-0 text-start shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        {open && (
          <div className="p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 className="text-xl font-semibold">{title}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={close}
                className="hover:bg-fg/10 -m-1 grid size-9 shrink-0 place-items-center rounded-lg transition"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            {children}
          </div>
        )}
      </dialog>
    </>
  )
}
