'use client'

import { useActionState, useTransition, type FormEvent } from 'react'
import { btn } from '@/components/marketing/site'
import { sendLead } from '@/lib/portal/actions'
import { field } from './ui'

export type LeadLabels = {
  name: string
  contact: string
  details: string
  submit: string
  sending: string
  sent: string
  errors: { invalid: string; busy: string }
}

/** The no-account enquiry form. */
export function LeadForm({ labels, topic }: { labels: LeadLabels; topic?: string }) {
  const [state, send] = useActionState(sendLead, undefined)
  const [sending, start] = useTransition()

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
    <form onSubmit={submit} className="space-y-4">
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
      <button disabled={sending} className={`${btn.primary} w-full disabled:opacity-60`}>
        {sending ? labels.sending : labels.submit}
      </button>
    </form>
  )
}
