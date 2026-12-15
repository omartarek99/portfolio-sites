import { ArrowUpRight, Mail } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { siWhatsapp } from 'simple-icons'
import { Logo } from '@/components/brand/Logo'
import { APP_NAME } from '@/lib/config'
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
            ? 'vz-title from-fg to-fg/55 bg-linear-to-b bg-clip-text text-4xl text-balance text-transparent md:text-6xl'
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

export async function SiteHeader() {
  const [t, locale] = await Promise.all([getTranslations('nav'), getLocale()])
  const links = [
    { href: localePath(locale, '/'), label: t('links.home') },
    { href: localePath(locale, '/services'), label: t('links.services') },
    { href: localePath(locale, '/pricing'), label: t('links.pricing') },
    { href: localePath(locale, '/about'), label: t('links.about') },
    { href: localePath(locale, '/portal'), label: t('links.portal') },
  ]

  return (
    <header className="bg-vz-bg/70 sticky top-0 z-40 backdrop-blur-lg">
      {/* Logo left, links centred, menu right, a hairline beneath. */}
      <div className="mx-auto max-w-6xl px-5">
        <nav className="border-fg/20 relative flex h-20 items-center gap-6 border-b md:h-24">
          <a href={localePath(locale, '/')} className="rounded-md">
            <Logo className="text-fg" size={30} />
          </a>
          <ul className="text-fg/80 absolute start-1/2 hidden -translate-x-1/2 items-center gap-6 text-sm md:flex lg:gap-12 lg:text-base xl:gap-14 rtl:translate-x-1/2">
            <NavLinks links={links} variant="bar" />
          </ul>
          <div className="ms-auto hidden shrink-0 items-center gap-4 text-sm md:flex">
            <LangLink to={locale === 'ar' ? 'en' : 'ar'} label={t('language')} />
            <ThemeToggle labels={{ light: t('theme.light'), dark: t('theme.dark') }} />
          </div>
          <div className="ms-auto flex shrink-0 items-center gap-2 md:hidden">
            <HeaderMenu label={t('options')}>
              <ul className="border-fg/10 mb-2 border-b pb-2">
                <NavLinks links={links} variant="menu" />
              </ul>
              <div className="space-y-2 p-2">
                <div className="flex min-h-11 items-center justify-between gap-4">
                  <span>{t('languageLabel')}</span>
                  <LangLink to={locale === 'ar' ? 'en' : 'ar'} label={t('language')} />
                </div>
                <div className="flex min-h-11 items-center justify-between gap-4">
                  <span>{t('theme.label')}</span>
                  <ThemeToggle labels={{ light: t('theme.light'), dark: t('theme.dark') }} />
                </div>
              </div>
            </HeaderMenu>
          </div>
        </nav>
      </div>
    </header>
  )
}

export async function SiteFooter() {
  const [t, locale, wa] = await Promise.all([getTranslations('nav'), getLocale(), waHref()])
  return (
    <footer className="border-fg/5 border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xs">
          <Logo className="text-fg" size={28} />
          <p className="text-fg/65 mt-3 text-sm">{t('footer.tagline')}</p>
        </div>
        <div className="flex flex-col gap-1 text-sm" dir="ltr">
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="text-fg/80 hover:text-fg inline-flex items-center gap-2 py-1 transition"
          >
            <WhatsAppIcon className="text-[#25D366]" />
            WhatsApp
            <ArrowUpRight className="size-3.5 opacity-60" aria-hidden="true" />
          </a>
          <a
            href={`mailto:${EMAIL}`}
            className="text-fg/80 hover:text-fg inline-flex items-center gap-2 py-1 transition"
          >
            <Mail className="text-vz-accent size-4" aria-hidden="true" />
            {t('email')}
          </a>
        </div>
      </div>
      <div className="border-fg/5 text-fg/60 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 border-t px-5 py-4 text-xs">
        <p>
          © {APP_NAME}. {t('footer.rights')}
        </p>
        <div className="flex gap-5">
          <a href={localePath(locale, '/legal/privacy')} className="hover:text-fg/70 inline-block py-2">
            {t('footer.privacy')}
          </a>
          <a href={localePath(locale, '/legal/terms')} className="hover:text-fg/70 inline-block py-2">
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
