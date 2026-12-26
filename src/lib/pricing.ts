/**
 * The packages on /pricing: ranges in US dollars. `plus` means "and up"; `featured` is the framed "Most popular" card.
 * Names and descriptions are in marketing.json under `pricing.<group>.plans.<key>`.
 */
export const PRICING = [
  {
    key: 'websites',
    monthly: false,
    plans: [
      { key: 'simple', min: 500, max: 1250, plus: false, featured: false },
      { key: 'business', min: 1750, max: 4000, plus: false, featured: true },
      { key: 'shop', min: 1900, max: 6000, plus: true, featured: false },
    ],
  },
  {
    key: 'maintenance',
    monthly: true,
    plans: [
      { key: 'basic', min: 60, max: 115, plus: false, featured: false },
      { key: 'business', min: 115, max: 290, plus: false, featured: false },
      { key: 'shop', min: 290, max: 700, plus: true, featured: false },
    ],
  },
] as const

/** Reads the `?plan=websites.business` a package button adds to the request form. Anything unknown is null. */
export function findPlan(value: string | undefined): { group: 'websites' | 'maintenance'; plan: string } | null {
  const [group, plan] = (value ?? '').split('.')
  const found = PRICING.find((g) => g.key === group)
  return found && found.plans.some((p) => p.key === plan) ? { group: found.key, plan } : null
}
