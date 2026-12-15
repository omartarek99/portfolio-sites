import type { ResolvingMetadata } from 'next'
import { pageMetadata } from '@/components/marketing/page-meta'
import { PricingSection } from '@/components/marketing/Pricing'

export const generateMetadata = (_props: unknown, parent: ResolvingMetadata) => pageMetadata('/pricing', 'pricing', parent)

/** Pricing: one-time prices per product. */
export default function PricingPage() {
  return <PricingSection />
}
