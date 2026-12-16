import { ArrowRight, Check } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { btn, localePath, SectionHead, Wrap } from './site'

/** One-time prices in Qatari riyals. Each is paid once per product: no monthly or yearly plans. */
export const PRODUCTS = [
  { key: 'presentation', price: 100 },
  { key: 'video', price: 200 },
  { key: 'website', price: 500 },
] as const

const NOTES = ['free', 'once', 'help'] as const

/**
 * The pricing page. The PayPal buttons are placeholders (disabled) until PayPal is linked:
 * replace each <button> with the PayPal button for that product.
 */
export async function PricingSection() {
  const [t, locale] = await Promise.all([getTranslations('marketing.pricing'), getLocale()])
  return (
    <>
      <Wrap>
        <SectionHead display as="h1" title={t('title')} subtitle={t('subtitle')} />
        <ul className="grid gap-5 md:grid-cols-3">
          {PRODUCTS.map(({ key, price }) => (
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
              {/* Placeholder until PayPal is linked. */}
              <button
                type="button"
                disabled
                className={`${btn.primary} mt-8 w-full cursor-not-allowed opacity-50`}
              >
                {t('pay')}
              </button>
              <p className="text-fg/60 mt-2 text-center text-xs">{t('soon')}</p>
            </li>
          ))}
        </ul>
      </Wrap>

      <Wrap className="pt-0 md:pt-0">
        <ul className="grid gap-4 md:grid-cols-3">
          {NOTES.map((key) => (
            <li key={key} className="border-fg/10 rounded-2xl border p-6">
              <h3 className="text-lg font-semibold">{t(`notes.${key}.title`)}</h3>
              <p className="text-fg/60 mt-2 text-sm text-pretty">{t(`notes.${key}.body`)}</p>
            </li>
          ))}
        </ul>
        <div className="mt-10 flex justify-center">
          <a href={localePath(locale, '/services#work')} className={btn.primary}>
            {t('cta')}
            <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </a>
        </div>
      </Wrap>
    </>
  )
}
