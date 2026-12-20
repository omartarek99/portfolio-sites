import type { Metadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { localePath, Wrap } from '@/components/marketing/site'
import { PasswordForm } from '@/components/portal/PasswordForm'
import { signOutEverywhere } from '@/lib/portal/actions'
import { currentUser } from '@/lib/portal/auth'

export const generateMetadata = async (): Promise<Metadata> => ({
  title: (await getTranslations('portal'))('account.title'),
  robots: { index: false },
})

/** Signed-in only: change the password, or end every session on every device. */
export default async function AccountPage() {
  const [t, locale, user] = await Promise.all([getTranslations('portal'), getLocale(), currentUser()])
  if (!user) redirect(localePath(locale, '/login'))
  return (
    <Wrap className="max-w-md">
      <h1 className="text-3xl font-semibold tracking-tight">{t('account.title')}</h1>
      <p className="text-fg/65 mt-2 text-sm">{user.email}</p>
      <h2 className="mt-10 text-lg font-semibold">{t('account.password.title')}</h2>
      <PasswordForm />
      <h2 className="mt-12 text-lg font-semibold">{t('account.everywhere.title')}</h2>
      <p className="text-fg/70 mt-2 text-sm text-pretty">{t('account.everywhere.body')}</p>
      <form action={signOutEverywhere} className="mt-4">
        <button className="border-fg/20 hover:bg-fg/5 rounded-lg border px-5 py-2.5 text-sm font-medium transition">
          {t('account.everywhere.button')}
        </button>
      </form>
    </Wrap>
  )
}
