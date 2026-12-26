import { BadgeCheck } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { PRICING } from '@/lib/pricing'
import { cn } from '@/lib/utils'
import { priceFont } from './price-font'
import { localePath, SectionHead, Wrap } from './site'

const usd = (n: number) => `$${n.toLocaleString('en-US')}`

/**
 * The pricing page: what a website costs to build, then what it costs to look after each month.
 * Each package is a tall card: name, who it is for, price, what is included, button. The most
 * popular one sits in a frame of the site's accent with a label. Prices appear on this page only.
 */
export async function PricingSection() {
  const [t, locale] = await Promise.all([getTranslations('marketing.pricing'), getLocale()])
  const request = localePath(locale, '/request')
  return (
    <Wrap className={priceFont.variable}>
      <SectionHead display as="h1" title={t('title')} subtitle={t('subtitle')} />
      <div className="space-y-16">
        {PRICING.map(({ key: group, monthly, plans }) => (
          <section key={group} aria-labelledby={`pricing-${group}`}>
            <div className="text-center">
              <h2 id={`pricing-${group}`} className="text-2xl font-semibold tracking-tight">
                {t(`${group}.title`)}
              </h2>
              <p className="text-fg/70 mt-1">{t(`${group}.body`)}</p>
            </div>
            {/* The top padding leaves room for the featured card's label, which rises above its neighbours. */}
            <ul
              className={cn(
                'mx-auto mt-8 grid max-w-sm gap-6 md:max-w-none md:grid-cols-3 md:gap-4 lg:gap-6',
                plans.some((plan) => plan.featured) && 'md:pt-9',
              )}
            >
              {plans.map(({ key, min, max, plus, featured }) => {
                const plan = `${group}.plans.${key}` as 'websites.plans.business'
                const name = t(`${plan}.name`)
                // "Everything in the smaller package, plus": the smallest has none.
                const inherits = t.has(`${plan}.plus`) ? t(`${plan}.plus`) : null
                // Left-to-right isolates: in Arabic the "$" and "+" would otherwise jump sides.
                const to = t('to', { max: `\u2066${usd(max)}${plus ? '+' : ''}\u2069` })
                const card = (
                  <div className={cn('bg-vz-card flex h-full flex-col rounded-[3px] p-7 lg:p-8', featured && 'py-[1.8125rem] lg:py-[2.0625rem]')}>
                    <h3 className="text-xl leading-tight font-semibold">{name}</h3>
                    <p className={cn('text-fg/70 mt-1 text-sm text-pretty md:min-h-10', monthly && 'xl:min-h-0')}>{t(`${plan}.body`)}</p>
                    <p className="mt-4 flex flex-wrap items-start gap-x-2">
                      <span className="vz-price text-4xl leading-none" dir="ltr">
                        {usd(min)}
                      </span>
                      <span className="text-base font-medium">
                        {to}
                        {monthly ? ` ${t('month')}` : ''}
                      </span>
                    </p>
                    <ul className="mt-6 mb-10 space-y-3 text-[0.9375rem] leading-snug">
                      {inherits ? (
                        <li className="flex items-start gap-2 font-semibold">
                          <BadgeCheck className="fill-vz-accent text-vz-card mt-px size-4.5 shrink-0" aria-hidden="true" />
                          {inherits}
                        </li>
                      ) : null}
                      {(t.raw(`${plan}.features`) as string[]).map((feature) => (
                        <li key={feature} className="flex items-start gap-2">
                          <BadgeCheck className="text-fg/70 mt-px size-4.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                          {feature}
                        </li>
                      ))}
                    </ul>
                    {/* Pinned to the bottom, so the three buttons line up whatever the lists hold. */}
                    <a
                      href={`${request}?plan=${group}.${key}`}
                      aria-label={`${t('cta')}: ${name}`}
                      className="bg-fg text-vz-bg hover:bg-fg/85 mt-auto flex min-h-12 items-center justify-center rounded-sm px-2 text-center text-sm font-medium lg:text-base transition-colors"
                    >
                      {t('cta')}
                    </a>
                  </div>
                )
                return featured ? (
                  <li
                    key={key}
                    className="bg-vz-accent flex flex-col rounded-sm p-1 pt-0 shadow-[0_8px_18px_rgb(0_0_0/0.1),0_33px_33px_rgb(0_0_0/0.09)] md:-mx-1 md:-mt-9 md:-mb-1"
                  >
                    <p className="text-vz-bg flex h-9 shrink-0 items-center justify-center text-xs font-semibold tracking-[0.08em] uppercase">
                      {t('popular')}
                    </p>
                    <div className="grow">{card}</div>
                  </li>
                ) : (
                  <li key={key} className="border-fg/15 rounded-sm border shadow-[0_2px_4px_-2px_rgb(0_0_0/0.12)]">
                    {card}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-fg/70 mt-14 text-center">
        {t('other')}{' '}
        <a href={request} className="text-fg inline-block py-1.5 font-medium underline underline-offset-4">
          {t('otherLink')}
        </a>
      </p>
    </Wrap>
  )
}
