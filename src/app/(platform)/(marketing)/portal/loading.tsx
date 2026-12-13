import { Wrap } from '@/components/marketing/site'

/** Shown at once while the projects are read from the database. */
export default function PortalLoading() {
  return (
    <Wrap>
      <div role="status" aria-busy="true" className="animate-pulse space-y-4 motion-reduce:animate-none">
        <div className="bg-fg/10 h-9 w-48 rounded-lg" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="bg-fg/[0.05] h-36 rounded-2xl" />
          <div className="bg-fg/[0.05] h-36 rounded-2xl" />
        </div>
      </div>
    </Wrap>
  )
}
