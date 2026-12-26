import { Mail, MapPin } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { siWhatsapp } from 'simple-icons'
import { Logo } from '@/components/brand/Logo'
import { whatsappUrl } from '@/lib/links'
import { cn } from '@/lib/utils'
import { HeaderMenu } from './HeaderMenu'
import { LangLink } from './LangLink'
import { NavLinks } from './NavLinks'
import { ThemeToggle } from './ThemeToggle'

/** Vizo's WhatsApp — the one contact channel of the public site. */
export const WHATSAPP = '97477418054'
export const EMAIL = 'omartarekesmat@gmail.com'

export async function waHref(): Promise<string> {
  const t = await getTranslations('marketing')
  return whatsappUrl(WHATSAPP, t('whatsappMessage'))
}

/** Internal link that keeps the visitor in their language (`/ar/...` for Arabic). */
export function localePath(locale: string, path: string): string {
  if (locale !== 'ar') return path
  return path === '/' ? '/ar' : path.startsWith('/#') ? `/ar${path.slice(1)}` : `/ar${path}`
}

export const btn = {
  primary:
    'inline-flex items-center justify-center gap-2 rounded-lg bg-fg px-5 py-2.5 text-sm font-medium text-vz-bg transition hover:bg-fg/85',
  ghost:
    'inline-flex items-center justify-center gap-2 rounded-lg border border-fg/15 px-5 py-2.5 text-sm font-medium text-fg transition hover:bg-fg/5',
}

export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('size-4 fill-current', className)}>
      <path d={siWhatsapp.path} />
    </svg>
  )
}

/** `display` sets the title in the slanted gradient face of the page titles (e.g. Showcase). */
export function SectionHead({
  title,
  subtitle,
  display,
  as: Heading = 'h2',
}: {
  title: string
  subtitle?: string
  display?: boolean
  /** The heading level. Use h1 for the first heading of a page that has no other. */
  as?: 'h1' | 'h2'
}) {
  return (
    <div className="mx-auto mb-12 max-w-2xl text-center">
      <Heading
        className={
          display
            ? 'vz-title from-(--vz-title-start) to-(--vz-title-end) bg-linear-to-b bg-clip-text text-4xl text-balance text-transparent md:text-6xl'
            : 'text-3xl font-semibold tracking-tight text-balance md:text-4xl'
        }
      >
        {title}
      </Heading>
      {subtitle ? <p className="text-fg/60 mt-4 text-pretty">{subtitle}</p> : null}
    </div>
  )
}

export function Wrap({ id, className, children }: { id?: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} className={cn('mx-auto w-full max-w-6xl scroll-mt-24 px-5 py-16 md:py-24', className)}>
      {children}
    </section>
  )
}

/**
 * The account parts (AccountLink) are passed in by the layout because they are server-only:
 * `account` on a laptop, `accountMobile` beside the phone menu, `accountInMenu` inside it.
 */
export async function SiteHeader({
  account,
  accountMobile,
  accountInMenu,
}: {
  account: ReactNode
  accountMobile: ReactNode
  accountInMenu: ReactNode
}) {
  const [t, locale] = await Promise.all([getTranslations('nav'), getLocale()])
  const links = [
    { href: localePath(locale, '/'), label: t('links.home') },
    { href: localePath(locale, '/services'), label: t('links.services') },
    { href: localePath(locale, '/pricing'), label: t('links.pricing') },
    { href: localePath(locale, '/about'), label: t('links.about') },
  ]

  return (
    <header className="bg-vz-bg/70 sticky top-0 z-40 backdrop-blur-lg">
      {/* Logo at the start, controls at the end, a hairline beneath. The two outer columns are always
          equally wide, so the links sit in the exact middle whatever the controls measure. */}
      <div className="mx-auto max-w-6xl px-5">
        <nav className="border-fg/20 relative flex h-20 items-center gap-2 sm:gap-6 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4 border-b md:h-24">
          <a href={localePath(locale, '/')} className="rounded-md lg:justify-self-start">
            <Logo className="text-fg" size={30} />
          </a>
          <ul className="text-fg/80 hidden items-center gap-5 text-sm lg:flex xl:gap-10 xl:text-base">
            <NavLinks links={links} variant="bar" />
          </ul>
          <div className="hidden shrink-0 items-center gap-3 text-sm lg:flex lg:justify-self-end">
            <LangLink locale={locale} label={t('languageLabel')} />
            <ThemeToggle labels={{ light: t('theme.light'), dark: t('theme.dark') }} />
            {account}
          </div>
          <div className="ms-auto flex shrink-0 items-center gap-1.5 sm:gap-2 lg:hidden">
            <LangLink locale={locale} label={t('languageLabel')} />
            {accountMobile}
            <HeaderMenu label={t('options')}>
              <ul className="border-fg/10 mb-2 border-b pb-2">
                <NavLinks links={links} variant="menu" />
              </ul>
              <div className="p-2">
                <div className="flex min-h-11 items-center justify-between gap-4">
                  <span>{t('theme.label')}</span>
                  <ThemeToggle labels={{ light: t('theme.light'), dark: t('theme.dark') }} />
                </div>
              </div>
              {accountInMenu}
            </HeaderMenu>
          </div>
        </nav>
      </div>
    </header>
  )
}

/** One row: contact details and the legal pages. WhatsApp is the floating button, so it is not repeated here. */
export async function SiteFooter() {
  const [t, locale] = await Promise.all([getTranslations('nav'), getLocale()])
  const link = 'hover:text-fg inline-flex min-h-9 items-center gap-2 transition'
  return (
    <footer className="border-fg/10 border-t">
      {/* The end padding keeps the floating WhatsApp button off the links. */}
      <div className="text-fg/70 mx-auto flex max-w-6xl flex-col gap-x-8 gap-y-2 px-5 py-8 pe-24 text-sm md:flex-row md:items-center">
        <p className="flex items-center gap-3">
          <Logo className="text-fg" size={24} />
        </p>
        <p className="flex items-center gap-2">
          <MapPin className="size-4 shrink-0 opacity-70" aria-hidden="true" />
          {t('footer.location')}
        </p>
        <a href={`mailto:${EMAIL}`} className={link}>
          <Mail className="size-4 shrink-0 opacity-70" aria-hidden="true" />
          {t('email')}
        </a>
        <div className="flex gap-6 md:ms-auto">
          <a href={localePath(locale, '/legal/privacy')} className={link}>
            {t('footer.privacy')}
          </a>
          <a href={localePath(locale, '/legal/terms')} className={link}>
            {t('footer.terms')}
          </a>
        </div>
      </div>
    </footer>
  )
}

/** Floating WhatsApp button on every public page. */
export async function WhatsAppFab() {
  const [t, wa] = await Promise.all([getTranslations('nav'), waHref()])
  return (
    <a
      href={wa}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('whatsapp')}
      className="fixed end-5 bottom-5 z-50 grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-lg shadow-black/40 transition hover:scale-105"
    >
      <WhatsAppIcon className="size-7" />
    </a>
  )
}
