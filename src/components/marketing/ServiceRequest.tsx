import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { LeadForm, type LeadLabels } from '@/components/portal/LeadForm'
import { RequestForm, type BriefLabels, type RequestLabels } from '@/components/portal/RequestForm'
import type { SERVICES } from '@/lib/portal/request'
import { sessionUser } from './AccountLink'
import { localePath } from './site'
import { RequestDialog } from './RequestDialog'

type Service = (typeof SERVICES)[number]

/**
 * The "Request your project" button under a service in Recent work. A signed-in customer gets the
 * project request (it appears in their projects and the team's Requests). A visitor sends it without
 * an account (it reaches the team's Requests as an enquiry), or logs in first to keep it in their projects.
 * Both forms can also send the request as a WhatsApp message.
 */
export function ServiceRequest({ service }: { service: Service }) {
  return (
    <Suspense fallback={<Dialog service={service} signedIn={false} />}>
      <SessionDialog service={service} />
    </Suspense>
  )
}

async function SessionDialog({ service }: { service: Service }) {
  const user = await sessionUser()
  return <Dialog service={service} signedIn={Boolean(user)} email={user?.email} />
}

async function Dialog({ service, signedIn, email }: { service: Service; signedIn: boolean; email?: string }) {
  const [t, portal, locale] = await Promise.all([
    getTranslations('marketing'),
    getTranslations('portal'),
    getLocale(),
  ])
  const name = t(`work.categories.${service}`)
  return (
    <RequestDialog
      label={t('work.request.button')}
      title={t('work.request.title', { service: name })}
      close={t('work.request.close')}
    >
      {signedIn ? (
        <RequestForm
          labels={portal.raw('request.form') as RequestLabels}
          brief={t.raw('enquiry.form') as BriefLabels}
          uploads={Boolean(process.env.BLOB_READ_WRITE_TOKEN)}
          service={service}
          email={email}
        />
      ) : (
        <>
          <p className="text-fg/65 mb-4 text-sm">
            {t('work.request.guest')}{' '}
            <a
              href={localePath(locale, '/login?next=services')}
              className="text-fg inline-block py-1 underline underline-offset-4"
            >
              {t('work.request.login')}
            </a>
          </p>
          <LeadForm labels={t.raw('lead') as LeadLabels} topic={name} />
        </>
      )}
    </RequestDialog>
  )
}
