'use client'

import { ArrowRight, Clapperboard, CodeXml, Presentation, X } from 'lucide-react'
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

const ICONS = { websites: CodeXml, videos: Clapperboard, presentations: Presentation } as const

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
      <ul className="grid gap-4 md:grid-cols-3">
        {services.map((key) => {
          const Icon = ICONS[key]
          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => setOpen(key)}
                className="group border-fg/10 hover:border-fg/30 bg-fg/[0.03] flex h-full w-full flex-col rounded-2xl border p-6 text-start transition"
              >
                <span className="bg-vz-accent/10 text-vz-accent grid size-11 place-items-center rounded-xl">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="mt-5 text-lg font-medium">{labels.items[key].title}</span>
                <span className="text-fg/70 mt-2 flex-1 text-sm leading-relaxed">
                  {labels.items[key].body}
                </span>
                <span className="text-fg mt-5 inline-flex items-center gap-2 text-sm font-medium">
                  {labels.request}
                  <ArrowRight
                    className="size-4 transition group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1"
                    aria-hidden="true"
                  />
                </span>
              </button>
            </li>
          )
        })}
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
              <h2 id="service-dialog-title" className="text-xl font-semibold">
                {labels.dialogTitle.replace('{service}', labels.items[open].title)}
              </h2>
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
