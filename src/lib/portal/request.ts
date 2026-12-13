/** Project requests sent by clients through the portal. Isomorphic. */
export const SERVICES = ['websites', 'videos', 'presentations'] as const

/** How many unanswered requests one client may have, so an open sign-up can't flood the portal. */
export const MAX_PENDING = 3

// Only our own upload storage is stored with a request or turned into a link.
const UPLOAD_URL = /(https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/enquiries\/[^\s]+)/i

export const isUploadUrl = (url: string) => url.match(UPLOAD_URL)?.[0] === url

/** A message cut into plain text and upload links; the links are at the odd positions. */
export const splitLinks = (body: string) => body.split(UPLOAD_URL)

/** A tappable link for what a visitor typed as their contact: an email or a phone number, else null. */
export function contactHref(contact: string): string | null {
  if (/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(contact)) return `mailto:${contact}`
  const digits = contact.replace(/[\s().-]/g, '')
  return /^\+?\d{7,15}$/.test(digits) ? `tel:${digits}` : null
}
