import type { Metadata, ResolvingMetadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { alternatesFor, inheritedImages, openGraphFor } from '@/components/marketing/page-meta'

const DOCS = ['privacy', 'terms'] as const
type Doc = (typeof DOCS)[number]

async function resolve(params: Promise<{ doc: string }>): Promise<Doc> {
  const { doc } = await params
  if (!(DOCS as readonly string[]).includes(doc)) notFound()
  return doc as Doc
}

/** Cut a sentence to a search-result length at a word boundary. */
function snippet(text: string, max = 155): string {
  if (text.length <= max) return text
  return `${text.slice(0, max).replace(/s+S*$/, '')}…`
}

export async function generateMetadata(
  { params }: { params: Promise<{ doc: string }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const [doc, t, locale] = await Promise.all([resolve(params), getTranslations('marketing'), getLocale()])
  const path = `/legal/${doc}`
  return {
    title: t(`legal.${doc}.title`),
    // The page's own opening line, so its description is in its own language and about itself.
    description: snippet((t.raw(`legal.${doc}.body`) as string[])[0]),
    alternates: alternatesFor(locale, path),
    openGraph: openGraphFor(locale, path, await inheritedImages(parent)),
  }
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const [doc, t] = await Promise.all([resolve(params), getTranslations('marketing')])
  return (
    <article className="mx-auto max-w-2xl px-5 py-20 md:py-28">
      <h1 className="vz-title text-4xl md:text-5xl">{t(`legal.${doc}.title`)}</h1>
      {(t.raw(`legal.${doc}.body`) as string[]).map((paragraph) => (
        <p key={paragraph} className="mt-5 leading-relaxed text-pretty text-fg/70">
          {paragraph}
        </p>
      ))}
    </article>
  )
}
