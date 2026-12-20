import { ArrowRight, ArrowUp, Smartphone } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { btn, localePath } from '../site'
import { display, Mesh } from './parts'

/** Chapter 8: the closing scene, an echo of the hero with the call to action and the Android app. */
export async function ClosingScene({ apkUrl }: { apkUrl: string }) {
  const [t, locale] = await Promise.all([getTranslations('marketing'), getLocale()])
  // The version is in the file's address (…/android-v0.3.9/…).
  const version = /android-v([\d.]+)\//.exec(apkUrl)?.[1]
  return (
    <section id="close" data-chapter={t('home.chapters.close')} className="relative isolate overflow-hidden">
      <Mesh />
      <div className="mx-auto flex min-h-[calc(100svh-var(--vz-head))] max-w-6xl flex-col items-center justify-center px-5 py-24 text-center">
        <h2 className={`${display} vz-echo vz-reveal max-w-[12ch] text-[clamp(3.5rem,12vw,11rem)] leading-[0.92] text-balance`}>
          {t('home.close.title')}
        </h2>
        <p className="text-fg/80 mt-8 max-w-md text-lg text-pretty">{t('cta.subtitle')}</p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <a href={localePath(locale, '/request')} className={`${btn.primary} px-6 py-3 text-base`}>
            {t('cta.request')}
            <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </a>
          <a href={apkUrl} download className={`${btn.ghost} px-6 py-3 text-base`}>
            <Smartphone className="size-4" aria-hidden="true" />
            {t('cta.android')}
            {version ? <span className="text-fg/55 font-normal">v{version}</span> : null}
          </a>
        </div>
        <a
          href="#intro"
          className="border-fg/20 text-fg/70 hover:text-fg hover:border-fg/50 mt-16 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition"
        >
          <ArrowUp className="size-4" aria-hidden="true" />
          {t('home.close.top')}
        </a>
      </div>
    </section>
  )
}
