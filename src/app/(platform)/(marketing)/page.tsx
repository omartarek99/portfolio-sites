import type { Metadata, ResolvingMetadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { CinemaCursor } from '@/components/marketing/home/CinemaCursor'
import { ClosingScene } from '@/components/marketing/home/ClosingScene'
import { Crafts } from '@/components/marketing/home/Crafts'
import { HeroFilm } from '@/components/marketing/home/HeroFilm'
import { ProofStrip } from '@/components/marketing/home/ProofStrip'
import { alternatesFor, inheritedImages, openGraphFor } from '@/components/marketing/page-meta'
import { APP_NAME, APP_URL } from '@/lib/config'
import { jsonLd } from '@/lib/json-ld'

const APK_URL = 'https://github.com/omartarek99/portfolio-sites/releases/download/android-v0.3.13/vizo-arm64.apk'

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
  const t = await getTranslations('marketing')
  // What search engines may show about the business. Only facts the page already shows publicly.
  const businessData = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: APP_NAME,
    url: APP_URL,
    description: t('meta.description'),
    knowsLanguage: ['en', 'ar'],
    serviceType: ['Website design', 'Web app development', 'Explainer videos', 'Presentations'],
    address: { '@type': 'PostalAddress', addressLocality: 'Doha', addressCountry: 'QA' },
    areaServed: 'Qatar',
    logo: `${APP_URL}/icon.svg`,
  }

  return (
    <div className="vz-home">
      {/* "<" is escaped so no text in the data can close the script tag */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(businessData) }}
      />
      {/* Short on purpose: work and process are on Services, prices on Pricing, the team on About. */}
      <HeroFilm />
      <Crafts />
      <ProofStrip />
      <ClosingScene apkUrl={APK_URL} />
      <CinemaCursor />
    </div>
  )
}
