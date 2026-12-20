import type { ResolvingMetadata } from 'next'
import { cardFont } from '@/components/marketing/card-font'
import { pageMetadata } from '@/components/marketing/page-meta'
import { AboutSection } from '@/components/marketing/sections'

export const generateMetadata = (_props: unknown, parent: ResolvingMetadata) => pageMetadata('/about', 'about', parent)

export default function AboutPage() {
  return (
    <div className={cardFont.variable}>
      <AboutSection />
    </div>
  )
}
