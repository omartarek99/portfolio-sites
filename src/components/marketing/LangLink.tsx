'use client'

import { usePathname } from 'next/navigation'
import { LOCALE_COOKIE } from '@/i18n/config'

/** Each language is written in its own script, so anyone can find theirs whatever the page is in. */
const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'ar', name: 'العربية' },
] as const

/**
 * The language choice: both languages by name, the current one filled in. Remembers it and opens the
 * same page. A phone has room for one, so it shows only the language to switch to.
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
            aria-current={current ? 'true' : undefined}
            className={`h-full items-center rounded-full px-3 text-sm whitespace-nowrap transition-colors ${
              current ? 'bg-fg text-vz-bg hidden font-medium sm:inline-flex' : 'text-fg/75 hover:text-fg inline-flex'
            }`}
            onClick={() => {
              document.cookie = `${LOCALE_COOKIE}=${code};path=/;max-age=31536000;samesite=lax`
            }}
          >
            {name}
          </a>
        )
      })}
    </div>
  )
}
