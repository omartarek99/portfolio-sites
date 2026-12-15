'use client'

import { ArrowRight, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { SERVICES } from '@/lib/portal/request'
import { RequestForm, type BriefLabels, type RequestLabels } from './RequestForm'

type Service = (typeof SERVICES)[number]
export type ServiceCardLabels = {
  items: Record<Service, { title: string; body: string }>
  request: string
  close: string
  dialogTitle: string
}

/** The client portal's services. Picking one opens a window with the request form for it. */
export function ServiceRequests({
  services,
  labels,
  form,
  brief,
  uploads,
}: {
  services: readonly Service[]
  labels: ServiceCardLabels
  form: RequestLabels
  brief: BriefLabels
  uploads: boolean
}) {
  const [open, setOpen] = useState<Service | null>(null)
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
      {/* Same cards as Recent work on the Services page (the category font comes from the page). */}
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        {services.map((key) => (
          <li key={key}>
            <button
              type="button"
              onClick={() => setOpen(key)}
              className="group border-fg/10 bg-fg/[0.03] hover:border-fg/30 hover:bg-fg/[0.06] flex h-full w-full flex-col items-center justify-center gap-2 rounded-2xl border p-5 text-center transition md:p-8"
            >
              <span className="vz-category text-lg md:text-2xl">{labels.items[key].title}</span>
              <span className="text-fg/65 inline-flex items-center gap-1 text-xs">
                {labels.request}
                <ArrowRight
                  className="size-3 transition group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-labelledby="service-dialog-title"
        onClose={() => setOpen(null)}
        onClick={(event) => event.target === event.currentTarget && setOpen(null)}
        className="bg-vz-bg text-fg border-fg/15 m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border p-0 shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        {open && (
          <div className="p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="service-dialog-title" className="text-xl font-semibold">
                  {labels.dialogTitle.replace('{service}', labels.items[open].title)}
                </h2>
                <p className="text-fg/65 mt-1 text-sm">{labels.items[open].body}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(null)}
                aria-label={labels.close}
                className="hover:bg-fg/10 -m-1 grid size-9 shrink-0 place-items-center rounded-lg transition"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            {/* Keyed so each service starts with a clean form. */}
            <RequestForm key={open} labels={form} brief={brief} uploads={uploads} service={open} />
          </div>
        )}
      </dialog>
    </>
  )
}
