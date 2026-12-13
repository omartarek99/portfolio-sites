'use client'

import { useTranslations } from 'next-intl'

/** Anything that fails while a page renders (usually the database) gets a way to try again. */
export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('portal.failed')
  return (
    <section className="mx-auto w-full max-w-md px-5 py-24 text-center">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="text-fg/65 mt-2">{t('body')}</p>
      <button type="button" onClick={() => retry()} className="bg-fg text-vz-bg hover:bg-fg/85 mt-6 rounded-lg px-5 py-2.5 text-sm font-medium transition">
        {t('retry')}
      </button>
    </section>
  )
}
