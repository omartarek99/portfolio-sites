import { getLocale, getTranslations } from 'next-intl/server'
import { PRICING } from '@/lib/pricing'
import { cn } from '@/lib/utils'
import { priceFont } from './price-font'
import { localePath, SectionHead, Wrap } from './site'

const usd = (n: number) => `$${n.toLocaleString('en-US')}`

/**
 * The pricing page: what a website costs to build, then what it costs to look after each month.
 * Each package is a centred card (name, large price, button, rule, what it is for) and the middle
 * one is inverted. Prices appear on this page only.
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
            <ul className="mx-auto mt-8 grid max-w-sm gap-6 md:max-w-none md:grid-cols-3 lg:gap-10">
              {plans.map(({ key, min, max, plus, featured }) => {
                const name = t(`${group}.plans.${key}.name`)
                // Left-to-right isolates: in Arabic the "$" and "+" would otherwise jump sides.
                const to = t('to', { max: `\u2066${usd(max)}${plus ? '+' : ''}\u2069` })
                return (
                  <li
                    key={key}
                    className={cn(
                      'flex flex-col items-center rounded-sm border px-6 py-9 text-center shadow-[0_4px_5px_1px_rgb(11_13_20/0.08)] lg:px-9',
                      featured ? 'bg-fg text-vz-bg border-transparent' : 'border-fg/15 bg-vz-card',
                    )}
                  >
                    <h3 className="text-2xl font-semibold">{name}</h3>
                    <p className="vz-price mt-3 text-[3.5rem] leading-none lg:text-[4rem]" dir="ltr">
                      {usd(min)}
                    </p>
                    <p className={cn('mt-3 text-sm', featured ? 'text-vz-bg/80' : 'text-fg/70')}>
                      {to}
                      {monthly ? ` ${t('month')}` : ''}
                    </p>
                    <a
                      href={`${request}?plan=${group}.${key}`}
                      aria-label={`${t('cta')}: ${name}`}
                      className={cn(
                        'mt-6 flex min-h-13 w-full items-center justify-center rounded-sm border-[3px] px-4 text-sm font-semibold transition-colors',
                        featured
                          ? 'border-vz-blue bg-vz-blue hover:border-[#1f49e0] hover:bg-[#1f49e0] text-white'
                          : 'border-vz-accent text-vz-accent hover:bg-vz-accent hover:text-vz-bg',
                      )}
                    >
                      {t('cta')}
                    </a>
                    <hr className={cn('my-6 w-25 border-t', featured ? 'border-vz-bg/30' : 'border-fg/20')} />
                    <p className={cn('text-sm text-pretty', featured ? 'text-vz-bg/80' : 'text-fg/70')}>
                      {t(`${group}.plans.${key}.body`)}
                    </p>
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
