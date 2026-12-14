/**
 * The site's public origin, for metadata, robots and the sitemap.
 * Uses NEXT_PUBLIC_SITE_URL when set, otherwise the Vercel production domain, otherwise localhost.
 */
export const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'http://localhost:3000')
