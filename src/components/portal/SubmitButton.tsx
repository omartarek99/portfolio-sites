'use client'

import type { ComponentProps } from 'react'
import { useFormStatus } from 'react-dom'

/**
 * A server-action form's button: disabled while the form is being sent, so a slow connection cannot
 * send twice. `confirm` asks first, for actions that cannot be undone.
 */
export function SubmitButton({
  confirm,
  className = '',
  onClick,
  ...props
}: ComponentProps<'button'> & { confirm?: string }) {
  const { pending } = useFormStatus()
  return (
    <button
      {...props}
      disabled={pending}
      aria-busy={pending}
      className={`${className} disabled:cursor-wait disabled:opacity-60`}
      onClick={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault()
        onClick?.(event)
      }}
    />
  )
}
