import { ArrowRight, Check, Plus } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { btn, localePath, SectionHead, Wrap } from './site'

/** One-time prices in Qatari riyals. Each is paid once per product: no monthly or yearly plans. */
export const PRODUCTS = [
  { key: 'presentation', price: 100, service: 'presentations' },
  { key: 'video', price: 200, service: 'videos' },
  { key: 'website', price: 500, service: 'websites' },
] as const

const NOTES = ['free', 'once', 'help'] as const

/**
 * The pricing page: starting prices for the team's work. When online payment exists, add its button to each card.
 */
export async function PricingSection() {
  const [t, locale] = await Promise.all([getTranslations('marketing.pricing'), getLocale()])
  const faq = t.raw('faq.items') as { q: string; a: string }[]
  return (
    <>
      <Wrap>
        <SectionHead display as="h1" title={t('title')} subtitle={t('subtitle')} />
        <ul className="grid gap-5 md:grid-cols-3">
          {PRODUCTS.map(({ key, price, service }) => (
            <li key={key} className="border-fg/10 bg-fg/[0.03] flex flex-col rounded-3xl border p-7">
              <h2 className="text-xl font-semibold">{t(`items.${key}.name`)}</h2>
              <p className="text-fg/70 mt-5 text-sm">{t('from')}</p>
              <p className="mt-1 flex items-baseline gap-2">
                <span className="text-vz-accent text-sm font-medium">{t('cur')}</span>
                <span className="text-5xl font-semibold tracking-tight tabular-nums">{price}</span>
              </p>
              <ul className="mt-6 flex-1 space-y-3 text-sm">
                {(t.raw(`items.${key}.features`) as string[]).map((feature) => (
                  <li key={feature} className="flex items-start gap-3">
                    <Check className="text-vz-accent mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <a href={`${localePath(locale, '/request')}?service=${service}`} className={`${btn.ghost} mt-8 self-start`}>
                {t('request')}
                <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </Wrap>

      <Wrap className="pt-0 md:pt-0">
        <ul className="border-fg/15 grid border-t md:grid-cols-3 md:gap-10">
          {NOTES.map((key) => (
            <li key={key} className="border-fg/15 border-b py-6 md:border-b-0">
              <h3 className="text-lg font-semibold">{t(`notes.${key}.title`)}</h3>
              <p className="text-fg/60 mt-2 text-sm text-pretty">{t(`notes.${key}.body`)}</p>
            </li>
          ))}
        </ul>
        <div className="mt-10 flex justify-center">
          <a href={localePath(locale, '/request')} className={btn.primary}>
            {t('cta')}
            <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </a>
        </div>
      </Wrap>

      <Wrap className="max-w-3xl pt-0 md:pt-0">
        <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">{t('faq.title')}</h2>
        {/* "<" is escaped so no text in the data can close the script tag */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: faq.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
            }).replace(/</g, '\\u003c'),
          }}
        />
        <div className="border-fg/15 mt-6 border-t">
          {faq.map(({ q, a }) => (
            <details key={q} className="border-fg/15 group border-b">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-medium [&::-webkit-details-marker]:hidden">
                {q}
                <Plus className="text-fg/60 size-5 shrink-0 transition group-open:rotate-45 motion-reduce:transition-none" aria-hidden="true" />
              </summary>
              <p className="text-fg/70 pb-5 text-pretty">{a}</p>
            </details>
          ))}
        </div>
      </Wrap>
    </>
  )
}
