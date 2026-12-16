'use client'

import { useActionState, useRef, useTransition, type FormEvent } from 'react'
import { btn } from '@/components/marketing/site'
import { sendLead } from '@/lib/portal/actions'
import { field } from './ui'
import { sendOnWhatsApp } from './whatsappSend'

export type LeadLabels = {
  name: string
  contact: string
  details: string
  submit: string
  whatsapp: string
  whatsappHello: string
  topic: string
  sending: string
  sent: string
  errors: { invalid: string; busy: string }
}

/** The no-account enquiry form: sent through the website (to the team's Requests) or as a WhatsApp message. */
export function LeadForm({ labels, topic }: { labels: LeadLabels; topic?: string }) {
  const [state, send] = useActionState(sendLead, undefined)
  const [sending, start] = useTransition()
  const form = useRef<HTMLFormElement>(null)
  const whatsapp = () => {
    const data = new FormData(form.current ?? undefined)
    const value = (key: string) => String(data.get(key) ?? '')
    sendOnWhatsApp(form.current, labels.whatsappHello, [
      [labels.topic, topic ?? ''],
      [labels.name, value('name')],
      [labels.contact, value('contact')],
      [labels.details, value('details')],
    ])
  }

  // Submitted by hand rather than through `action`, which would empty the form after an error.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    start(() => send(data))
  }

  if (state?.sent)
    return (
      <p role="status" className="border-fg/10 rounded-2xl border p-5 text-center">
        {labels.sent}
      </p>
    )

  return (
    <form ref={form} onSubmit={submit} className="space-y-4">
      <label className="block text-sm">
        {labels.name}
        <input name="name" required maxLength={80} autoComplete="name" className={field} />
      </label>
      <label className="block text-sm">
        {labels.contact}
        <input name="contact" required minLength={5} maxLength={120} className={field} />
      </label>
      <label className="block text-sm">
        {labels.details}
        <textarea name="details" required rows={4} maxLength={1200} className={field} />
      </label>
      {topic && <input type="hidden" name="topic" value={topic} />}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      {state?.error && (
        <p role="alert" className="text-vz-danger text-sm">
          {labels.errors[state.error]}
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
