import { Mail, Smartphone } from 'lucide-react'
import type { Metadata, ResolvingMetadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { EnquiryForm, type EnquiryLabels } from '@/components/marketing/EnquiryForm'
import { IntroTerminal } from '@/components/marketing/IntroTerminal'
import { alternatesFor, inheritedImages, openGraphFor } from '@/components/marketing/page-meta'
import { btn, EMAIL, SectionHead, waHref, WHATSAPP, WhatsAppIcon, Wrap } from '@/components/marketing/site'
import { APP_NAME, APP_URL } from '@/lib/config'
import { jsonLd } from '@/lib/json-ld'

const APK_URL = 'https://github.com/omartarek99/portfolio-sites/releases/download/android-v0.2.1/vizo-arm64.apk'

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const [locale, t] = await Promise.all([getLocale(), getTranslations('marketing')])
  return {
    title: { absolute: t('meta.title') },
    description: t('meta.description'),
    alternates: alternatesFor(locale, '/'),
    openGraph: openGraphFor(locale, '/', await inheritedImages(parent)),
  }
}

export default async function HomePage() {
  const [t, wa] = await Promise.all([getTranslations('marketing'), waHref()])
  // What search engines may show about the business. Only facts the page already shows publicly.
  const businessData = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: APP_NAME,
    url: APP_URL,
    description: t('meta.description'),
    telephone: `+${WHATSAPP}`,
    knowsLanguage: ['en', 'ar'],
    serviceType: ['Website design', 'Web app development', 'Explainer videos', 'Presentations'],
    founder: { '@type': 'Person', name: 'Omar Tarek' },
  }

  return (
    <>
      {/* "<" is escaped so no text in the data can close the script tag */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(businessData) }}
      />
      {/* Page title */}
      <div className="mx-auto flex max-w-6xl justify-center px-5 pt-20 text-center md:pt-28">
        <h1 className="vz-title vz-hero-title max-w-5xl bg-linear-to-b from-fg to-fg/55 bg-clip-text text-5xl text-balance text-transparent sm:text-6xl md:text-7xl lg:text-8xl">
          {t('hero.title')}
        </h1>
      </div>

      {/* Project call to action */}
      <Wrap>
        <div className="relative overflow-hidden rounded-3xl border border-fg/10 px-6 py-16 text-center md:py-20">
          <div
            aria-hidden="true"
            className="absolute inset-x-0 -bottom-32 h-64 rounded-[100%] bg-[radial-gradient(closest-side,rgb(46_91_255/0.5),transparent)] blur-2xl"
          />
          <h2 className="relative text-3xl font-semibold tracking-tight text-balance md:text-4xl">{t('cta.title')}</h2>
          <p className="relative mx-auto mt-4 max-w-md text-fg/60">{t('cta.subtitle')}</p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <a href={wa} target="_blank" rel="noopener noreferrer" className={btn.primary}>
              <WhatsAppIcon />
              {t('cta.button')}
            </a>
            <a href={`mailto:${EMAIL}`} className={btn.ghost}>
              <Mail className="size-4" aria-hidden="true" />
              {t('cta.email')}
            </a>
            <a href="#start" className={btn.ghost}>
              {t('enquiry.link')}
            </a>
            <a href={APK_URL} download className={btn.ghost}>
              <Smartphone className="size-4" aria-hidden="true" />
              {t('cta.android')}
            </a>
          </div>
        </div>
      </Wrap>

      {/* Intro terminal: who Omar is and what Vizo makes */}
      <Wrap>
        <IntroTerminal />
      </Wrap>

      {/* Start a project: a quick brief sent on WhatsApp */}
      <Wrap id="start" className="max-w-3xl">
        <SectionHead title={t('enquiry.title')} />
        <EnquiryForm
          phone={WHATSAPP}
          labels={t.raw('enquiry.form') as EnquiryLabels}
          buttonClass={btn.primary}
          uploads={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
        />
      </Wrap>
    </>
  )
}
