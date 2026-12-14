import { cn } from '@/lib/utils'

/** "New project" pill with a pulsing dot, laid over the newest project's image. */
export function NewBadge({ label, className }: { label: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/60 px-3 py-1 text-xs font-semibold tracking-wide text-white uppercase backdrop-blur',
        className,
      )}
    >
      <span className="relative flex size-2" aria-hidden="true">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#f5c46b] opacity-75 motion-reduce:animate-none" />
        <span className="relative inline-flex size-2 rounded-full bg-[#f5c46b]" />
      </span>
      {label}
    </span>
  )
}
