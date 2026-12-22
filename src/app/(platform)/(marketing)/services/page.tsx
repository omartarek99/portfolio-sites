import type { ResolvingMetadata } from 'next'
import { pageMetadata } from '@/components/marketing/page-meta'
import { Performance } from '@/components/marketing/Performance'
import { RequestCta, StepsSection, WorkSection } from '@/components/marketing/sections'
import { Wrap } from '@/components/marketing/site'

export const generateMetadata = (_props: unknown, parent: ResolvingMetadata) => pageMetadata('/services', 'services', parent)

/** Services: the work by service, how fast it is, how a project runs, and the call to request a project. */
export default function ServicesPage() {
  return (
    <>
      <WorkSection />
      <Performance />
      <StepsSection />
      <Wrap>
        <RequestCta />
      </Wrap>
    </>
  )
}
