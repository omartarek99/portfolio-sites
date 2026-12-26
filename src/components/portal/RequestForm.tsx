'use client'

import { upload } from '@vercel/blob/client'
import { useActionState, useRef, useState, useTransition, type FormEvent } from 'react'
import { btn } from '@/components/marketing/site'
import { requestAsGuest, requestProject, type RequestState } from '@/lib/portal/actions'
import { SERVICES } from '@/lib/portal/request'
import { UPLOAD_ACCEPT, UPLOAD_MAX_BYTES, UPLOAD_MAX_FILES } from '@/lib/uploads'
import { field } from './ui'
import { sendOnWhatsApp } from './whatsappSend'

/** The questions about the work itself (`marketing.enquiry.form`). */
export type BriefLabels = {
  service: string
  services: Record<(typeof SERVICES)[number], string>
  budget: string
  budgets: string[]
  deadline: string
  deadlines: string[]
  details: string
  detailsPlaceholder: string
  optional: string
  files: string
  filesHint: string
  filesLimit: string
  uploadError: string
}

export type RequestLabels = {
  title: string
  person: string
  name: string
  phone: string
  phoneHint: string
  email: string
  submit: string
  whatsapp: string
  whatsappHello: string
  sending: string
  sent: string
  errors: { invalid: string; limit: string; contact: string; busy: string }
}

/**
 * The "request a project" form. For a logged-in customer, sent through the website it becomes a project in their
 * account; for a visitor (`guest`) the same form reaches the team as a website enquiry; "Send by WhatsApp" opens a chat with the same details instead (files are then shared in the chat).
 */
export function RequestForm({
  labels,
  brief,
  uploads,
  service,
  project,
  email,
  guest = false,
}: {
  labels: RequestLabels
  brief: BriefLabels
  /** File uploads are offered only once Blob storage is configured. */
  uploads: boolean
  /** A service chosen beforehand (the portal's service cards): the form then asks no service question. */
  service?: (typeof SERVICES)[number]
  /** A first name for the project (the package chosen on /pricing), for the customer to keep or change. */
  project?: string
  /** The account's email, filled in for the customer to keep or change. */
  email?: string
  /** A visitor without an account: asks their name too, and sends an enquiry instead of a project. */
  guest?: boolean
}) {
  const [problem, setProblem] = useState('')
  const [sending, start] = useTransition()
  const form = useRef<HTMLFormElement>(null)
  const whatsapp = () => {
    const data = new FormData(form.current ?? undefined)
    const value = (key: string) => String(data.get(key) ?? '')
    const pick = (list: string[], key: string) => list[Number(value(key))] ?? ''
    const chosen = value('service') as (typeof SERVICES)[number]
    sendOnWhatsApp(form.current, labels.whatsappHello, [
      [brief.service, brief.services[chosen] ?? ''],
      [labels.person, value('person')],
      [labels.name, value('name')],
      [labels.phone, value('phone')],
      [labels.email, value('email')],
      [brief.budget, pick(brief.budgets, 'budget')],
      [brief.deadline, pick(brief.deadlines, 'deadline')],
      [brief.details, value('details')],
    ])
  }
  const [state, send] = useActionState(async (previous: RequestState, data: FormData) => {
    const files = data.getAll('files').filter((f): f is File => f instanceof File && f.size > 0)
    data.delete('files')
    try {
      for (const file of files) {
        const blob = await upload(`enquiries/${file.name}`, file, {
          access: 'public',
          handleUploadUrl: '/api/upload',
        })
        data.append('fileName', file.name)
        data.append('fileUrl', blob.url)
      }
    } catch {
      setProblem(brief.uploadError)
      return previous
    }
    return (guest ? requestAsGuest : requestProject)(previous, data)
  }, undefined)

  // Submitted by hand rather than through `action`, which would empty the form after an error.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const files = data.getAll('files').filter((f): f is File => f instanceof File && f.size > 0)
    if (files.length > UPLOAD_MAX_FILES || files.some((f) => f.size > UPLOAD_MAX_BYTES))
      return setProblem(brief.filesLimit)
    setProblem('')
    start(() => send(data))
  }

  const error = problem || (state?.error && labels.errors[state.error])

  if (state?.sent)
    return (
      <p role="status" className="border-fg/10 rounded-2xl border p-5 text-sm">
        {labels.sent}
      </p>
    )

  return (
    <form
      ref={form}
      onSubmit={submit}
      className={service ? 'space-y-3' : 'border-fg/10 space-y-3 self-start rounded-2xl border p-5'}
    >
      {!service && <h2 className="font-medium">{labels.title}</h2>}
      {guest && (
        <>
          <label className="block text-sm">
            {labels.person}
            <input name="person" required maxLength={80} autoComplete="name" className={field} />
          </label>
          {/* Honeypot: hidden from people, so only bots fill it. */}
          <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
        </>
      )}
      <label className="block text-sm">
        {labels.name}
        <input name="name" required maxLength={100} defaultValue={project} className={field} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          {labels.phone}
          <input
            name="phone"
            type="tel"
            required
            maxLength={30}
            autoComplete="tel"
            placeholder={labels.phoneHint}
            dir="ltr"
            pattern="[+0-9 ().\-]{7,30}"
            className={field}
          />
        </label>
        <label className="block text-sm">
          {labels.email}
          <input
            name="email"
            type="email"
            required
            maxLength={120}
            autoComplete="email"
            dir="ltr"
            defaultValue={email}
            className={field}
          />
        </label>
      </div>
      {service ? (
        <input type="hidden" name="service" value={service} />
      ) : (
        <label className="block text-sm">
          {brief.service}
          <select name="service" className={field}>
            {SERVICES.map((key) => (
              <option key={key} value={key}>
                {brief.services[key]}
              </option>
            ))}
          </select>
        </label>
      )}
      {(['budget', 'deadline'] as const).map((key) => (
        <label key={key} className="block text-sm">
          {brief[key]}
          <select name={key} className={field}>
            {brief[`${key}s`].map((option, i) => (
              <option key={option} value={i}>
                {option}
              </option>
            ))}
          </select>
        </label>
      ))}
      <label className="block text-sm">
        {brief.details} <span className="text-fg/65">({brief.optional})</span>
        <textarea
          name="details"
          rows={4}
          maxLength={1200}
          placeholder={brief.detailsPlaceholder}
          className={field}
        />
      </label>
      {uploads && (
        <label className="block text-sm">
          {brief.files} <span className="text-fg/65">({brief.filesHint})</span>
          <input name="files" type="file" multiple accept={UPLOAD_ACCEPT} className={`${field} text-sm`} />
        </label>
      )}
      {error && (
        <p role="alert" className="text-vz-danger text-sm">
          {error}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <button disabled={sending} className={`${btn.primary} w-full disabled:opacity-60`}>
          {sending ? labels.sending : labels.submit}
        </button>
        <button type="button" onClick={whatsapp} className={`${btn.ghost} w-full`}>
          {labels.whatsapp}
        </button>
      </div>
    </form>
  )
}
