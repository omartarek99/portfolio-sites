'use client'

import { useTranslations } from 'next-intl'
import { useActionState } from 'react'
import type { AuthState } from '@/lib/portal/actions'
import { btn } from '@/components/marketing/site'
import { field } from './ui'

/** Login or registration form; `alt` is the link to the other one, `next` where to go after (see afterAuth). */
export function AuthForm({
  mode,
  action,
  alt,
  next,
}: {
  mode: 'login' | 'register'
  action: (state: AuthState, form: FormData) => Promise<AuthState>
  alt: string
  next?: 'services'
}) {
  const t = useTranslations('portal')
  const [state, submit, pending] = useActionState(action, undefined)
  const other = mode === 'login' ? 'register' : 'login'
  return (
    <form action={submit} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      {mode === 'register' && (
        <label className="block text-sm">
          {t('auth.name')}
          <input name="name" autoComplete="name" maxLength={80} required className={field} />
        </label>
      )}
      <label className="block text-sm">
        {t('auth.email')}
        <input
          name="email"
          type="email"
          autoComplete="email"
          maxLength={120}
          required
          dir="ltr"
          className={field}
        />
      </label>
      <label className="block text-sm">
        {t('auth.password')}
        <input
          name="password"
          type="password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          minLength={mode === 'register' ? 10 : undefined}
          required
          dir="ltr"
          className={field}
        />
      </label>
      {state?.error && (
        <p role="alert" className="text-vz-danger text-sm">
          {t(`err.${state.error}`)}
        </p>
      )}
      <button disabled={pending} className={`${btn.primary} w-full disabled:opacity-60`}>
        {t(`${mode}.submit`)}
      </button>
      <p className="text-fg/65 text-center text-sm">
        {t(`${mode}.switch`)}{' '}
        <a href={alt} className="text-fg underline">
          {t(`${other}.submit`)}
        </a>
      </p>
    </form>
  )
}
