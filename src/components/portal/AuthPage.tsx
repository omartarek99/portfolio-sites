import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { localePath, Wrap } from '@/components/marketing/site'
import { login, register } from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'
import { AuthForm } from './AuthForm'

export const authMetadata = (mode: 'login' | 'register') => async (): Promise<Metadata> => ({
  title: (await getTranslations('portal'))(`${mode}.title`),
  robots: { index: false },
})

/** The login and registration pages share this layout. */
export async function AuthPage({ mode, next }: { mode: 'login' | 'register'; next?: 'services' }) {
  const [t, locale] = await Promise.all([getTranslations('portal'), getLocale()])
  if (await currentUser()) redirect(localePath(locale, next ? '/services' : '/portal'))
  return (
    <Wrap className="max-w-md">
      <h1 className="mb-8 text-center text-3xl font-semibold tracking-tight">{t(`${mode}.title`)}</h1>
      <AuthForm
        mode={mode}
        action={mode === 'login' ? login : register}
        alt={localePath(locale, mode === 'login' ? '/register' : '/login') + (next ? `?next=${next}` : '')}
        next={next}
      />
    </Wrap>
  )
}
