import type { Metadata, ResolvingMetadata } from 'next'
import { getLocale, getTranslations } from 'next-intl/server'
import { APP_NAME } from '@/lib/config'

/** The path of a page in a language: English has no prefix, Arabic lives under /ar. */
const inLocale = (locale: string, path: string) => (locale === 'ar' ? `/ar${path === '/' ? '' : path}` : path)

/** Canonical link and en/ar alternates (hreflang) for a page. */
export function alternatesFor(locale: string, path: string): NonNullable<Metadata['alternates']> {
  return {
    canonical: inLocale(locale, path),
    languages: { en: path, ar: inLocale('ar', path), 'x-default': path },
  }
}

/**
 * The share-preview image(s) Next builds from opengraph-image.png. A page that sets its own
 * `openGraph` replaces its parent's, so without passing these through the preview image
 * would disappear from every page.
 */
export async function inheritedImages(parent: ResolvingMetadata) {
  const images = (await parent).openGraph?.images
  return images ? (Array.isArray(images) ? images : [images]) : []
}

/** Open Graph fields shared by every page: its own URL, language, site name and preview image. */
export function openGraphFor(
  locale: string,
  path: string,
  images: Awaited<ReturnType<typeof inheritedImages>>,
): NonNullable<Metadata['openGraph']> {
  const ar = locale === 'ar'
  return {
    images,
    type: 'website',
    siteName: APP_NAME,
    url: inLocale(locale, path),
    locale: ar ? 'ar_AR' : 'en_US',
    alternateLocale: [ar ? 'en_US' : 'ar_AR'],
  }
}

/** Title, description and en/ar alternates for a Vizo page named in the nav (`nav.links.<key>`). */
export async function pageMetadata(path: string, key: string, parent: ResolvingMetadata): Promise<Metadata> {
  const [locale, nav, t] = await Promise.all([getLocale(), getTranslations('nav'), getTranslations('marketing')])
  return {
    title: nav(`links.${key}`),
    // A page that has its own description uses it; the others share the site's.
    description: t.has(`meta.pages.${key}`) ? t(`meta.pages.${key}`) : t('meta.description'),
    alternates: alternatesFor(locale, path),
    openGraph: openGraphFor(locale, path, await inheritedImages(parent)),
  }
}
