import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { AccountLink } from '@/components/marketing/AccountLink'
import { FONTS } from '@/components/marketing/fonts'
import { SiteFooter, SiteHeader, WhatsAppFab } from '@/components/marketing/site'
import { THEME_SCRIPT } from '@/components/marketing/ThemeToggle'

/** Frame shared by every public page of the Vizo site. */
export default async function MarketingLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('common')
  return (
    <div className={`${FONTS} vz bg-vz-bg text-fg min-h-screen antialiased`}>
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <a
        href="#main"
        className="focus:bg-fg focus:text-vz-bg sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:px-4 focus:py-2"
      >
        {t('a11y.skipToContent')}
      </a>
      <SiteHeader
        account={<AccountLink />}
        accountMobile={<AccountLink variant="mobile" />}
        accountInMenu={<AccountLink variant="menu" />}
      />
      <main id="main">{children}</main>
      <SiteFooter />
      <WhatsAppFab />
    </div>
  )
}
