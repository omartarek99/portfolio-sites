import { Smartphone } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { btn } from '../site'
import { display, Mesh } from './parts'

/** The end of the home page: the Android app, over the hero's desert. */
export async function ClosingScene({ apkUrl }: { apkUrl: string }) {
  const t = await getTranslations('marketing')
  // The version is in the file's address (…/android-v0.3.9/…).
  const version = /android-v([\d.]+)\//.exec(apkUrl)?.[1]
  return (
    <section id="close" className="relative isolate overflow-hidden">
      <Mesh />
      <div className="mx-auto flex max-w-6xl flex-col items-center px-5 py-24 text-center md:py-32">
        <h2 className={`${display} vz-echo text-[clamp(2.75rem,8vw,7rem)] leading-none text-balance`}>{t('home.app.title')}</h2>
        <p className="text-fg/80 mt-6 max-w-md text-lg text-pretty">{t('home.app.body')}</p>
        <a href={apkUrl} download className={`${btn.primary} mt-8 px-6 py-3 text-base`}>
          <Smartphone className="size-4" aria-hidden="true" />
          {t('home.app.download')}
          {version ? <span className="font-normal opacity-70">v{version}</span> : null}
        </a>
      </div>
    </section>
  )
}
