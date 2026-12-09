/**
 * Request routing for the Vizo site.
 *
 *   /ar/<path>              → the same page in Arabic (sets x-sc-locale)
 *   /en/<path>              → redirect to /<path> (English has no prefix)
 *   /demo/<template>/(ar/)? → a live demo website (rendered from template JSON)
 *
 * The internal /s/ folder that renders demos is not reachable directly in production.
 * A page that must not exist (hidden demo, internal folder, unknown legal document) gets the
 * site's real 404 page with a 404 status: an empty response left visitors on a blank page, and
 * letting the page itself call notFound() answered 200 (a "soft 404" that search engines penalise).
 */
import { NextResponse, type NextRequest } from 'next/server'
import { isLegalDoc } from '@/lib/legal'
import { HIDDEN_DEMOS } from '@/templates/hidden'

const LOCALE_HEADER = 'x-sc-locale'

function startsWithSegment(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

function rewriteTo(request: NextRequest, pathname: string, headers?: Headers): NextResponse {
  const url = request.nextUrl.clone()
  url.pathname = pathname
  return NextResponse.rewrite(url, headers ? { request: { headers } } : undefined)
}

/** Answer with the 404 page. A path no route matches is what makes Next render it, with status 404. */
function notFoundPage(request: NextRequest): NextResponse {
  return rewriteTo(request, '/page-not-found')
}

/** /legal/<name> or /ar/legal/<name>: the name, when the path has that shape. */
function legalName(pathname: string): string | null {
  return pathname.match(/^(?:\/ar)?\/legal\/([^/]+)\/?$/)?.[1] ?? null
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl

  if (process.env.NODE_ENV === 'production' && pathname.startsWith('/s/')) return notFoundPage(request)

  const legal = legalName(pathname)
  if (legal !== null && !isLegalDoc(legal)) return notFoundPage(request)

  if (pathname.startsWith('/demo/')) {
    const [, templateId, ...tail] = pathname.split('/').filter(Boolean)
    if (templateId && HIDDEN_DEMOS.has(templateId)) return notFoundPage(request)
    if (templateId) {
      const locale = tail[0] === 'en' || tail[0] === 'ar' ? tail.shift()! : 'default'
      return rewriteTo(request, ['/s', `tpl--${templateId}`, locale, ...tail].join('/'))
    }
  }

  if (startsWithSegment(pathname, '/en')) {
    const url = request.nextUrl.clone()
    url.pathname = pathname.slice(3) || '/'
    return NextResponse.redirect(url, 308)
  }
  if (startsWithSegment(pathname, '/ar')) {
    const headers = new Headers(request.headers)
    headers.set(LOCALE_HEADER, 'ar')
    return rewriteTo(request, pathname.slice(3) || '/', headers)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|_next/webpack-hmr|fonts/|stock/|templates/|images/|showcase/|favicon\\.ico|icon\\.|.*\\.mp4$).*)',
  ],
}
