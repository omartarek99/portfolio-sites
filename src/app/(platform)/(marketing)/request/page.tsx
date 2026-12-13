import type { Metadata, ResolvingMetadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { alternatesFor, inheritedImages, openGraphFor } from '@/components/marketing/page-meta'
import { localePath, Wrap } from '@/components/marketing/site'
import { LeadForm, type LeadLabels } from '@/components/portal/LeadForm'
import { currentUser } from '@/lib/portal/auth'

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const [locale, t] = await Promise.all([getLocale(), getTranslations('marketing')])
  return {
    title: t('lead.title'),
    description: t('lead.subtitle'),
    alternates: alternatesFor(locale, '/request'),
    openGraph: openGraphFor(locale, '/request', await inheritedImages(parent)),
  }
}

export default async function RequestPage() {
  const [t, locale, user] = await Promise.all([getTranslations('marketing'), getLocale(), currentUser()])
  if (user) redirect(localePath(locale, '/portal'))
  return (
    <Wrap className="max-w-md">
      <h1 className="text-center text-3xl font-semibold tracking-tight">{t('lead.title')}</h1>
      <p className="text-fg/65 mt-3 mb-8 text-center">{t('lead.subtitle')}</p>
      <LeadForm labels={t.raw('lead') as LeadLabels} />
      {/* Chat and milestone updates live in the client portal, which needs an account. */}
      <p className="text-fg/65 mt-8 text-center text-sm">
        {t('lead.account')}{' '}
        <a href={localePath(locale, '/register')} className="text-fg inline-block py-1.5 underline underline-offset-4">
          {t('lead.register')}
        </a>
        {' · '}
        <a href={localePath(locale, '/login')} className="text-fg inline-block py-1.5 underline underline-offset-4">
          {t('lead.login')}
        </a>
      </p>
    </Wrap>
  )
}
