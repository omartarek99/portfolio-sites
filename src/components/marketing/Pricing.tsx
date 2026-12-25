import { ArrowRight } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { btn, localePath, SectionHead, Wrap } from './site'

/** Price ranges in US dollars. `max` with `plus` means "and up". Prices appear on this page only. */
const GROUPS = [
  {
    key: 'websites',
    monthly: false,
    plans: [
      { key: 'simple', min: 500, max: 1250, plus: false },
      { key: 'business', min: 1750, max: 4000, plus: false },
      { key: 'shop', min: 1900, max: 6000, plus: true },
    ],
  },
  {
    key: 'maintenance',
    monthly: true,
    plans: [
      { key: 'basic', min: 60, max: 115, plus: false },
      { key: 'business', min: 115, max: 290, plus: false },
      { key: 'shop', min: 290, max: 700, plus: true },
    ],
  },
] as const

const usd = (n: number) => `$${n.toLocaleString('en-US')}`

/** The pricing page: what a website costs to build, then what it costs to look after each month. */
export async function PricingSection() {
  const [t, locale] = await Promise.all([getTranslations('marketing.pricing'), getLocale()])
  return (
    <Wrap>
      <SectionHead display as="h1" title={t('title')} subtitle={t('subtitle')} />
      <div className="space-y-14">
        {GROUPS.map(({ key: group, monthly, plans }) => (
          <section key={group} aria-labelledby={`pricing-${group}`}>
            <h2 id={`pricing-${group}`} className="text-2xl font-semibold tracking-tight">
              {t(`${group}.title`)}
            </h2>
            <p className="text-fg/70 mt-1">{t(`${group}.body`)}</p>
            <ul className="mt-6 grid gap-4 md:grid-cols-3">
              {plans.map(({ key, min, max, plus }) => (
                <li key={key} className="border-fg/10 bg-fg/[0.03] rounded-3xl border p-7">
                  <h3 className="text-lg font-semibold">{t(`${group}.plans.${key}.name`)}</h3>
                  <p className="mt-4 flex flex-wrap items-baseline gap-x-2">
                    {/* Left to right in Arabic too, so the range never flips. */}
                    <span dir="ltr" className="text-3xl font-semibold tracking-tight whitespace-nowrap tabular-nums">
                      {usd(min)}–{usd(max)}
                      {plus ? '+' : ''}
                    </span>
                    {monthly ? <span className="text-fg/70 text-sm">{t('month')}</span> : null}
                  </p>
                  <p className="text-fg/70 mt-4 text-sm text-pretty">{t(`${group}.plans.${key}.body`)}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="border-fg/15 mt-14 flex flex-col items-start justify-between gap-6 border-t pt-8 md:flex-row md:items-center">
        <p className="text-fg/70 max-w-xl text-pretty">{t('other')}</p>
        <a href={localePath(locale, '/request')} className={`${btn.primary} shrink-0`}>
          {t('cta')}
          <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </a>
      </div>
    </Wrap>
  )
}
