import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

const APP_NAME = process.env.APP_NAME ?? 'Vizo'
const ROOT_DOMAIN = process.env.ROOT_DOMAIN ?? 'localhost:3000'

// The content policy, enforced. Scripts still allow 'unsafe-inline': Next adds inline scripts to every
// page, and per-request nonces would stop the pages being prerendered. Everything else is locked down:
// no plugins, no foreign frames, forms and requests only to this site and Vercel storage, images only
// over https. So a script injected by mistake still could not send data to another site.
const CONTENT_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https://*.public.blob.vercel-storage.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.vercel-storage.com https://vitals.vercel-insights.com https://va.vercel-scripts.com",
  'frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://www.google.com https://www.figma.com https://w.soundcloud.com https://view.officeapps.live.com',
  "form-action 'self'",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ')

const nextConfig: NextConfig = {
  // The showcase page was folded into Services (Recent work).
  async redirects() {
    return [
      { source: '/showcase', destination: '/services#work', permanent: true },
      { source: '/ar/showcase', destination: '/ar/services#work', permanent: true },
    ]
  },

  // Next 16 caching model: data is dynamic by default, `'use cache'` opts in.
  // Public sites are cached and revalidated on publish; the platform
  // (dashboard, editor, admin) opts out with `export const instant = false`.
  cacheComponents: true,
  partialPrefetching: true,

  // End-to-end tests build into their own folder so they never collide with `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || '.next',

  // Exposed to the browser. APP_NAME is the single rename constant (SPEC §1).
  env: {
    NEXT_PUBLIC_APP_NAME: APP_NAME,
    NEXT_PUBLIC_ROOT_DOMAIN: ROOT_DOMAIN,
  },

  experimental: {
    // Several root layouts (platform, user sites, editor canvas) share one 404.
    globalNotFound: true,
    // The platform renders per request by design (session, locale). Only validate
    // "instant navigation" on segments that opt in with `export const instant = true`.
    instantInsights: { validationLevel: 'manual-warning' },
  },

  // Local data (dev database, uploads, screenshots) is never part of a deployment;
  // tracing into it also collides with MongoDB's lock files while the dev DB runs.
  outputFileTracingExcludes: { '*': ['.data/**', '.db/**', '.next-e2e/**', 'tests/**', 'docs/**'] },

  images: {
    // Widths used by `imageUrl()` in src/lib/media-url.ts — keep in sync.
    deviceSizes: [360, 480, 640, 828, 1080, 1280, 1600, 1920, 2400],
    imageSizes: [64, 96, 128, 192, 256],
    qualities: [60, 75, 85],
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      // Work added from /dashboard/showcase. Only this site's own store, and only that folder.
      { protocol: 'https', hostname: 'zy9vkdfzz9vktsme.public.blob.vercel-storage.com', pathname: '/showcase/**' },
    ],
  },

  // Baseline security headers on every response (HSTS comes from Vercel).
  // No script-src CSP: Next's inline bootstrap and the theme script would need nonces.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: CONTENT_POLICY },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
        ],
      },
      // Files in public/ are not fingerprinted, so they cannot be cached forever. A day, then a
      // quiet refresh in the background, saves a revalidation round trip per file on every
      // repeat visit (the default is max-age=0, so each one was re-checked every time).
      {
        source: '/:folder(showcase|images|stock|templates|fonts)/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
      {
        source: '/showcase-explainer.:ext(mp4|webm)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
    ]
  },

  turbopack: {
    // Pin the workspace root to this project (a stray lockfile higher up would otherwise confuse it).
    root: __dirname,
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default withNextIntl(nextConfig)
