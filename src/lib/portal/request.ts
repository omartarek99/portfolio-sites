/** Project requests sent by clients through the portal. Isomorphic. */
export const SERVICES = ['websites', 'presentations', 'videos', 'invitations', 'games', 'menus'] as const

/** A customer project's status: waiting for an answer, accepted (in progress) or declined. */
export const REQUEST_STATUSES = ['requested', 'active', 'declined'] as const
export type RequestStatus = (typeof REQUEST_STATUSES)[number]

/** How many unanswered requests one client may have, so an open sign-up can't flood the portal. */
export const MAX_PENDING = 3

// Only our own upload storage is stored with a request or turned into a link.
const UPLOAD_URL = /(https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/enquiries\/[^\s]+)/i

export const isUploadUrl = (url: string) => url.match(UPLOAD_URL)?.[0] === url

/** The six Recent work categories on the Services page; the admin adds work to them from /dashboard/showcase. */
export const SHOWCASE_CATEGORIES = [
  'websites',
  'presentations',
  'videos',
  'invitations',
  'games',
  'menus',
] as const
export type ShowcaseCategory = (typeof SHOWCASE_CATEGORIES)[number]

/** A showcase picture the admin uploaded to our own storage (/dashboard/showcase). */
export const isShowcaseImage = (url: string) =>
  /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/showcase\/[^\s"'<>]+$/i.test(url)

/** A message cut into plain text and upload links; the links are at the odd positions. */
export const splitLinks = (body: string) => body.split(UPLOAD_URL)

const EMAIL = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/

/** An email address as typed, or null when it does not look like one. */
export const cleanEmail = (value: string) => (EMAIL.test(value.trim()) ? value.trim() : null)

/** A phone number reduced to an optional + and 7-15 digits, or null. */
export function cleanPhone(value: string): string | null {
  const digits = value.replace(/[\s().-]/g, '')
  return /^\+?\d{7,15}$/.test(digits) ? digits : null
}

/** A WhatsApp chat with this number (wa.me wants the digits only, country code included). */
export const whatsappHref = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '')}`

/** A tappable link for what a visitor typed as their contact: an email or a phone number, else null. */
export function contactHref(contact: string): string | null {
  if (/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(contact)) return `mailto:${contact}`
  const digits = contact.replace(/[\s().-]/g, '')
  return /^\+?\d{7,15}$/.test(digits) ? `tel:${digits}` : null
}
