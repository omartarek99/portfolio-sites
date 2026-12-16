import { WHATSAPP } from '@/components/marketing/site'
import { whatsappUrl } from '@/lib/links'

/**
 * "Send by WhatsApp" on the request forms: checks the form like a normal submit, then opens a chat
 * with Vizo, the request already written out. Nothing is saved on the site.
 */
export function sendOnWhatsApp(form: HTMLFormElement | null, hello: string, lines: [string, string][]) {
  if (!form?.reportValidity()) return
  const body = lines
    .filter(([, value]) => value.trim())
    .map(([label, value]) => `${label.replace(/[?:؟]\s*$/, '')}: ${value.trim()}`)
  window.open(whatsappUrl(WHATSAPP, [hello, '', ...body].join('\n')), '_blank', 'noopener,noreferrer')
}
