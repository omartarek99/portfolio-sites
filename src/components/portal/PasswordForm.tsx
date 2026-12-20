'use client'

import { useTranslations } from 'next-intl'
import { useActionState } from 'react'
import { btn } from '@/components/marketing/site'
import { changePassword } from '@/lib/portal/actions'
import { field } from './ui'

/** Current password, new password, and the result. Other devices are signed out on success. */
export function PasswordForm() {
  const t = useTranslations('portal')
  const [state, submit, pending] = useActionState(changePassword, undefined)
  return (
    <form action={submit} className="mt-4 space-y-4">
      <label className="block text-sm">
        {t('account.password.current')}
        <input name="current" type="password" autoComplete="current-password" required dir="ltr" className={field} />
      </label>
      <label className="block text-sm">
        {t('account.password.next')}
        <input name="next" type="password" autoComplete="new-password" minLength={10} required dir="ltr" className={field} />
      </label>
      {state?.error && (
        <p role="alert" className="text-vz-danger text-sm">
          {t(`account.password.err.${state.error}`)}
        </p>
      )}
      {state?.done && (
        <p role="status" className="text-sm">
          {t('account.password.done')}
        </p>
      )}
      <button disabled={pending} className={`${btn.primary} disabled:opacity-60`}>
        {t('account.password.submit')}
      </button>
    </form>
  )
}
