'use client'

import { upload } from '@vercel/blob/client'
import { useActionState, useRef, useState, useTransition, type FormEvent } from 'react'
import { btn } from '@/components/marketing/site'
import { SHOWCASE_CATEGORIES, type ShowcaseCategory } from '@/lib/portal/request'
import { addShowcase, type ShowcaseState } from '@/lib/portal/showcase'
import { SHOWCASE_IMAGE_TYPES, UPLOAD_MAX_BYTES } from '@/lib/uploads'

export type ShowcaseFormLabels = {
  title: string
  category: string
  name: string
  body: string
  url: string
  urlHint: string
  image: string
  imageHint: string
  imageUrl: string
  submit: string
  sending: string
  added: string
  errors: { invalid: string; image: string; link: string; upload: string; size: string }
}

const glassField =
  'vz-glass-field mt-1 block w-full px-3 py-2 text-base outline-none transition focus:border-fg/40'

/** The admin's "add to Recent work" form. With Blob storage the picture is uploaded; without, its address is pasted. */
export function ShowcaseForm({
  labels,
  categories,
  uploads,
}: {
  labels: ShowcaseFormLabels
  categories: Record<ShowcaseCategory, string>
  uploads: boolean
}) {
  const form = useRef<HTMLFormElement>(null)
  const [problem, setProblem] = useState('')
  const [sending, start] = useTransition()
  const [state, send] = useActionState(async (previous: ShowcaseState, data: FormData) => {
    const file = data.get('file')
    data.delete('file')
    if (file instanceof File && file.size > 0) {
      try {
        const blob = await upload(`showcase/${file.name}`, file, {
          access: 'public',
          handleUploadUrl: '/api/upload',
        })
        data.set('image', blob.url)
      } catch {
        setProblem(labels.errors.upload)
        return previous
      }
    }
    const next = await addShowcase(previous, data)
    if (next?.added) form.current?.reset()
    return next
  }, undefined)

  // Submitted by hand rather than through `action`, which would empty the form after an error.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const file = data.get('file')
    if (file instanceof File && file.size > UPLOAD_MAX_BYTES) return setProblem(labels.errors.size)
    setProblem('')
    start(() => send(data))
  }

  const error = problem || (state?.error && labels.errors[state.error])

  return (
    <form ref={form} onSubmit={submit} className="space-y-3">
      <h2 className="text-xl font-medium">{labels.title}</h2>
      <label className="block text-sm">
        {labels.category}
        <select name="category" required className={glassField}>
          {SHOWCASE_CATEGORIES.map((key) => (
            <option key={key} value={key}>
              {categories[key]}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        {labels.name}
        <input name="title" required maxLength={80} className={glassField} dir="auto" />
      </label>
      <label className="block text-sm">
        {labels.body}
        <textarea name="body" rows={3} maxLength={300} className={glassField} dir="auto" />
      </label>
      <label className="block text-sm">
        {labels.url} <span className="text-fg/60">({labels.urlHint})</span>
        <input
          name="url"
          type="url"
          maxLength={500}
          placeholder="https://"
          className={glassField}
          dir="ltr"
        />
      </label>
      {uploads ? (
        <label className="block text-sm">
          {labels.image} <span className="text-fg/60">({labels.imageHint})</span>
          <input
            name="file"
            type="file"
            required
            accept={SHOWCASE_IMAGE_TYPES.join(',')}
            className={`${glassField} text-sm`}
          />
        </label>
      ) : (
        <label className="block text-sm">
          {labels.imageUrl}
          <input
            name="image"
            type="url"
            required
            maxLength={500}
            placeholder="https://"
            className={glassField}
            dir="ltr"
          />
        </label>
      )}
      {error && (
        <p role="alert" className="text-vz-danger text-sm">
          {error}
        </p>
      )}
      {!error && state?.added && (
        <p role="status" className="text-sm text-emerald-500">
          {labels.added}
        </p>
      )}
      <button type="submit" disabled={sending} className={`${btn.primary} w-full disabled:opacity-60`}>
        {sending ? labels.sending : labels.submit}
      </button>
    </form>
  )
}
