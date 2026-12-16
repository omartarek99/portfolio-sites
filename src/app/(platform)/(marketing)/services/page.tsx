import type { ResolvingMetadata } from 'next'
import { IntroTerminal } from '@/components/marketing/IntroTerminal'
import { pageMetadata } from '@/components/marketing/page-meta'
import { Performance } from '@/components/marketing/Performance'
import { StepsSection, WorkSection } from '@/components/marketing/sections'
import { Wrap } from '@/components/marketing/site'

export const generateMetadata = (_props: unknown, parent: ResolvingMetadata) => pageMetadata('/services', 'services', parent)

/** Services: the work by service, how fast it is, how a project runs, and the intro terminal. */
export default function ServicesPage() {
  return (
    <>
      <WorkSection />
      <Performance />
      <StepsSection />
      <Wrap>
        <IntroTerminal />
      </Wrap>
    </>
  )
}
