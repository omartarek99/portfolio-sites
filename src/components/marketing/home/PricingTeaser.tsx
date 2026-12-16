import { ArrowRight } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'
import { PRODUCTS } from '../Pricing'
import { btn, localePath } from '../site'
import { display, Eyebrow } from './parts'

/** Chapter 7: the three real one-time prices as oversized lines, then a link to the pricing page. */
export async function PricingTeaser() {
  const [t, locale] = await Promise.all([getTranslations('marketing'), getLocale()])
  return (
    <section id="pricing" data-chapter={t('home.chapters.pricing')} className="mx-auto max-w-6xl px-5 py-24 md:py-32">
      <Eyebrow index={7}>{t('home.pricing.eyebrow')}</Eyebrow>
      <h2 className={`${display} mt-8 text-[clamp(3rem,9vw,8.5rem)] leading-[0.92]`}>{t('pricing.title')}</h2>
      <ul className="border-fg/15 mt-16 border-t">
        {PRODUCTS.map(({ key, price }) => (
          <li key={key} className="vz-reveal border-fg/15 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b py-8 md:py-10">
            <h3 className="text-2xl font-semibold tracking-tight md:text-4xl">{t(`pricing.items.${key}.name`)}</h3>
            <p className="flex items-end gap-3">
              <span className="text-fg/65 pb-2 text-sm md:pb-4">
                {t('pricing.from')} <span className="text-vz-accent font-medium">{t('pricing.cur')}</span>
              </span>
              <span className={`${display} text-[clamp(3.5rem,10vw,8.5rem)] leading-[0.85]`}>{price}</span>
            </p>
          </li>
        ))}
      </ul>
      <a href={localePath(locale, '/pricing')} className={`${btn.ghost} mt-12 px-6 py-3 text-base`}>
        {t('home.pricing.cta')}
        <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
      </a>
    </section>
  )
}
