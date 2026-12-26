'use client'

import { usePathname } from 'next/navigation'
import { LOCALE_COOKIE } from '@/i18n/config'

/** Shown as two-letter codes; the full name, in the language itself, is the tooltip and what screen readers say. */
const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'ar', name: 'العربية' },
] as const

/**
 * The language choice: EN and AR, the current one filled in. Remembers it and opens the same page.
 */
export function LangLink({ locale, label }: { locale: string; label: string }) {
  const path = usePathname().replace(/^\/ar(?=\/|$)/, '') || '/'
  return (
    <div role="group" aria-label={label} className="border-fg/25 inline-flex h-10 shrink-0 rounded-full border p-0.5 lg:h-9">
      {LANGUAGES.map(({ code, name }) => {
        const current = code === locale
        return (
          <a
            key={code}
            href={code === 'ar' ? `/ar${path === '/' ? '' : path}` : path}
            lang={code}
            hrefLang={code}
            title={name}
            aria-label={`${name} (${code.toUpperCase()})`}
            aria-current={current ? 'true' : undefined}
            className={`inline-flex h-full w-10 items-center justify-center sm:w-11 rounded-full text-sm font-medium transition-colors ${
              current ? 'bg-fg text-vz-bg' : 'text-fg/75 hover:text-fg'
            }`}
            onClick={() => {
              document.cookie = `${LOCALE_COOKIE}=${code};path=/;max-age=31536000;samesite=lax`
            }}
          >
            {code.toUpperCase()}
          </a>
        )
      })}
    </div>
  )
}
