import { CONTACT } from './content';
import type { Brief, Locale } from './schemas';

/** Exact greetings the website uses for its WhatsApp links. */
export const GREETING: Record<Locale, string> = {
  en: "Hi Vizo! I'd like to talk about a project.",
  ar: 'مرحبًا Vizo! أودّ التحدث عن مشروع.',
};

/** https://wa.me/<number>?text=<encoded>. Always-valid URL (no unsafe characters in `text`). */
export const waUrl = (text: string) => `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(text)}`;
export const mailUrl = (subject?: string) =>
  `mailto:${CONTACT.email}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
export const telUrl = () => `tel:${CONTACT.tel}`;

/** Labels resolved by the caller from i18n so this stays pure and locale-agnostic. */
export interface BriefLabels {
  intro: string; // "Hi Vizo! I just sent a brief."
  ref: string;
  service: string;
  budget: string;
  deadline: string;
  name: string;
  details: string;
  values: { service: string; budget: string; deadline: string };
}

/** Pre-filled WhatsApp message continuing a saved brief. Capped so the URL stays well under client limits. */
export function briefMessage(brief: Pick<Brief, 'name' | 'details'>, refCode: string, l: BriefLabels): string {
  const lines = [
    l.intro,
    `${l.ref}: ${refCode}`,
    `${l.service}: ${l.values.service}`,
    `${l.budget}: ${l.values.budget}`,
    `${l.deadline}: ${l.values.deadline}`,
  ];
  if (brief.name?.trim()) lines.push(`${l.name}: ${brief.name.trim()}`);
  if (brief.details?.trim()) lines.push(`${l.details}: ${brief.details.trim().slice(0, 600)}`);
  return lines.join('\n');
}
