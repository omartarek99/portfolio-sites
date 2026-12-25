import type { ResolvingMetadata } from 'next'
import { pageMetadata } from '@/components/marketing/page-meta'
import { StepsSection, WorkSection } from '@/components/marketing/sections'

export const generateMetadata = (_props: unknown, parent: ResolvingMetadata) => pageMetadata('/services', 'services', parent)

/** Services: the work by category (each category ends with its own request button), then how a project runs. */
export default function ServicesPage() {
  return (
    <>
      <WorkSection />
      <StepsSection />
    </>
  )
}
