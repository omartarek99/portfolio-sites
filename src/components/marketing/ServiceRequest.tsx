import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { AuthForm } from '@/components/portal/AuthForm'
import { login } from '@/lib/portal/actions'
import { RequestForm, type BriefLabels, type RequestLabels } from '@/components/portal/RequestForm'
import type { SERVICES } from '@/lib/portal/request'
import { sessionUser } from './AccountLink'
import { localePath } from './site'
import { RequestDialog } from './RequestDialog'

type Service = (typeof SERVICES)[number]

/**
 * The "Request your project" button under a service in Recent work. A signed-in customer gets the
 * project request (it appears in their projects and the team's Requests); a visitor is asked to
 * log in first, in the same window, and comes back to Services afterwards.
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
          <h3 className="text-lg font-semibold">{t('work.request.loginTitle')}</h3>
          <p className="text-fg/65 mt-1 mb-5 text-sm">{t('work.request.guest')}</p>
          <AuthForm
            mode="login"
            action={login}
            alt={localePath(locale, '/register?next=services')}
            next="services"
          />
        </>
      )}
    </RequestDialog>
  )
}
