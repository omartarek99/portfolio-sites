'use client'

import { upload } from '@vercel/blob/client'
import { useActionState, useRef, useState, useTransition, type FormEvent } from 'react'
import { btn } from '@/components/marketing/site'
import { SHOWCASE_CATEGORIES, type ShowcaseCategory } from '@/lib/portal/request'
import { addShowcase, type ShowcaseState } from '@/lib/portal/showcase'
import { SHOWCASE_ACCEPT } from '@/lib/uploads'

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
  uploading: string
  errors: { invalid: string; image: string; link: string; upload: string }
}

const glassField =
  'vz-glass-field mt-1 block w-full px-3 py-2 text-base outline-none transition focus:border-fg/40'

/**
 * The admin's "add to Recent work" form. With Blob storage any number of pictures and videos are uploaded, of any
 * size (big ones in parts); without storage, one picture address is pasted.
 */
export function ShowcaseForm({
  labels,
  categories,
  uploads,
  defaultCategory,
}: {
  labels: ShowcaseFormLabels
  categories: Record<ShowcaseCategory, string>
  uploads: boolean
  /** The category tab the admin is on. */
  defaultCategory?: ShowcaseCategory
}) {
  const form = useRef<HTMLFormElement>(null)
  const [problem, setProblem] = useState('')
  const [sending, start] = useTransition()
  const [progress, setProgress] = useState('')
  const [state, send] = useActionState(async (previous: ShowcaseState, data: FormData) => {
    const picked = data.getAll('file').filter((f): f is File => f instanceof File && f.size > 0)
    data.delete('file')
    try {
      for (const [i, file] of picked.entries()) {
        setProgress(labels.uploading.replace('{n}', String(i + 1)).replace('{total}', String(picked.length)))
        const blob = await upload(`showcase/${file.name}`, file, {
          access: 'public',
          handleUploadUrl: '/api/upload',
          multipart: file.size > 50 * 1024 * 1024,
        })
        data.append('files', blob.url)
      }
    } catch {
      setProgress('')
      setProblem(labels.errors.upload)
      return previous
    }
    setProgress('')
    const next = await addShowcase(previous, data)
    if (next?.added) form.current?.reset()
    return next
  }, undefined)

  // Submitted by hand rather than through `action`, which would empty the form after an error.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setProblem('')
    start(() => send(data))
  }

  const error = problem || (state?.error && labels.errors[state.error])

  return (
    <form ref={form} onSubmit={submit} className="space-y-3">
      <h2 className="text-xl font-medium">{labels.title}</h2>
      <label className="block text-sm">
        {labels.category}
        <select
          key={defaultCategory}
          name="category"
          required
          defaultValue={defaultCategory}
          className={glassField}
        >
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
            multiple
            required
            accept={SHOWCASE_ACCEPT}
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
        {sending ? progress || labels.sending : labels.submit}
      </button>
    </form>
  )
}
