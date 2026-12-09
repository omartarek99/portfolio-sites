/** The legal documents the site publishes: /legal/<name> in each language. */
export const LEGAL_DOCS = ['privacy', 'terms'] as const
export type LegalDoc = (typeof LEGAL_DOCS)[number]

export function isLegalDoc(name: string): name is LegalDoc {
  return (LEGAL_DOCS as readonly string[]).includes(name)
}
