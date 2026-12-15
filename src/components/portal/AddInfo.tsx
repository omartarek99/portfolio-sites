'use client'

import { upload } from '@vercel/blob/client'
import { useState, type FormEvent } from 'react'
import { btn } from '@/components/marketing/site'
import { postMessage } from '@/lib/portal/actions'
import { UPLOAD_ACCEPT, UPLOAD_MAX_BYTES, UPLOAD_MAX_FILES } from '@/lib/uploads'

export type AddInfoLabels = {
  placeholder: string
  files: string
  filesHint: string
  filesLimit: string
  uploadError: string
  submit: string
  sending: string
  sent: string
}

const glassField =
  'vz-glass-field mt-1 block w-full px-3 py-2 text-base outline-none transition focus:border-fg/40'

/** More details for a project: text and files, posted to its messages so the team sees them. */
export function AddInfo({
  projectId,
  labels,
  uploads,
}: {
  projectId: string
  labels: AddInfoLabels
  /** File uploads are offered only once Blob storage is configured. */
  uploads: boolean
}) {
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [problem, setProblem] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const text = String(data.get('details') ?? '').trim()
    const files = data.getAll('files').filter((f): f is File => f instanceof File && f.size > 0)
    if (!text && files.length === 0) return
    if (files.length > UPLOAD_MAX_FILES || files.some((f) => f.size > UPLOAD_MAX_BYTES))
      return setProblem(labels.filesLimit)
    setProblem('')
    setSent(false)
    setSending(true)
    try {
      const links: string[] = []
      for (const file of files) {
        const blob = await upload(`enquiries/${file.name}`, file, {
          access: 'public',
          handleUploadUrl: '/api/upload',
        })
        links.push(`- ${file.name.slice(0, 80)}: ${blob.url}`)
      }
      const message = new FormData()
      message.set('projectId', projectId)
      message.set(
        'body',
        [text, links.length > 0 ? `${labels.files}:\n${links.join('\n')}` : ''].filter(Boolean).join('\n\n'),
      )
      await postMessage(message)
      form.reset()
      setSent(true)
    } catch {
      setProblem(labels.uploadError)
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <textarea
        name="details"
        rows={4}
        maxLength={1500}
        placeholder={labels.placeholder}
        aria-label={labels.placeholder}
        className={glassField}
        dir="auto"
      />
      {uploads && (
        <label className="block text-sm">
          {labels.files} <span className="text-fg/65">({labels.filesHint})</span>
          <input
            name="files"
            type="file"
            multiple
            accept={UPLOAD_ACCEPT}
            className={`${glassField} text-sm`}
          />
        </label>
      )}
      {problem && (
        <p role="alert" className="text-vz-danger text-sm">
          {problem}
        </p>
      )}
      {sent && (
        <p role="status" className="text-sm text-emerald-600 dark:text-emerald-400">
          {labels.sent}
        </p>
      )}
      <button disabled={sending} className={`${btn.primary} w-full disabled:opacity-60`}>
        {sending ? labels.sending : labels.submit}
      </button>
    </form>
  )
}
