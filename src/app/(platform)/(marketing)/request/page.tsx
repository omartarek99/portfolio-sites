import type { Metadata, ResolvingMetadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { alternatesFor, inheritedImages, openGraphFor } from '@/components/marketing/page-meta'
import { localePath, Wrap } from '@/components/marketing/site'
import { LeadForm, type LeadLabels } from '@/components/portal/LeadForm'
import { RequestForm, type BriefLabels, type RequestLabels } from '@/components/portal/RequestForm'
import { currentUser } from '@/lib/portal/auth'
import { SERVICES } from '@/lib/portal/request'
import { findPlan } from '@/lib/pricing'

export async function generateMetadata(_props: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const [locale, t] = await Promise.all([getLocale(), getTranslations('marketing')])
  return {
    title: t('lead.title'),
    description: t('lead.subtitle'),
    alternates: alternatesFor(locale, '/request'),
    openGraph: openGraphFor(locale, '/request', await inheritedImages(parent)),
  }
}

/**
 * Request a project. `?service=<key>` picks the service (the app's service screens open it this way);
 * `?plan=<group>.<plan>` is a package from /pricing, which names the request for the visitor and the team.
 * A signed-in customer gets the full request form (phone, email, budget, files); a visitor the enquiry form.
 */
export default async function RequestPage({ searchParams }: { searchParams: Promise<{ service?: string; plan?: string }> }) {
  const [t, portal, locale, user, { service: wanted, plan: wantedPlan }] = await Promise.all([
    getTranslations('marketing'),
    getTranslations('portal'),
    getLocale(),
    currentUser(),
    searchParams,
  ])
  const plan = findPlan(wantedPlan)
  const service = plan ? 'websites' : SERVICES.find((key) => key === wanted)
  // "Business website", or "Monthly maintenance: Business" where the plan's name alone says too little.
  const planName = plan && t(`pricing.${plan.group}.plans.${plan.plan as 'business'}.name`)
  const chosen = plan
    ? plan.group === 'maintenance' ? `${t('pricing.maintenance.title')}: ${planName}` : planName
    : service && t(`work.categories.${service}`)
  if (user)
    return (
      <Wrap className="max-w-md">
        {/* Without a chosen service the form has its own title and service question. */}
        {chosen && (
          <h1 className="mb-8 text-center text-3xl font-semibold tracking-tight">
            {t('work.request.title', { service: chosen })}
          </h1>
        )}
        <div>
          <RequestForm
            labels={portal.raw('request.form') as RequestLabels}
            brief={t.raw('enquiry.form') as BriefLabels}
            uploads={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
            service={service}
            project={plan && chosen ? chosen : undefined}
            email={user.email}
          />
        </div>
      </Wrap>
    )
  return (
    <Wrap className="max-w-md">
      <h1 className="text-center text-3xl font-semibold tracking-tight text-balance">
        {chosen ? t('work.request.title', { service: chosen }) : t('lead.title')}
      </h1>
      <p className="text-fg/65 mt-3 mb-8 text-center">{t('lead.subtitle')}</p>
      <LeadForm
        labels={t.raw('lead') as LeadLabels}
        topic={chosen || undefined}
      />
      {/* Chat and milestone updates live in the client portal, which needs an account. */}
      <p className="text-fg/65 mt-8 text-center text-sm">
        {t('lead.account')}{' '}
        <a
          href={localePath(locale, '/register')}
          className="text-fg inline-block py-1.5 underline underline-offset-4"
        >
          {t('lead.register')}
        </a>
        {' · '}
        <a
          href={localePath(locale, '/login')}
          className="text-fg inline-block py-1.5 underline underline-offset-4"
        >
          {t('lead.login')}
        </a>
      </p>
    </Wrap>
  )
}
