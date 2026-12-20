import { cn } from '@/lib/utils'

/** "New project" pill with a small dot, laid over the newest project's image. */
export function NewBadge({ label, className }: { label: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/60 px-3 py-1 text-xs font-semibold tracking-wide text-white uppercase backdrop-blur',
        className,
      )}
    >
      <span aria-hidden="true" className="size-2 rounded-full bg-[#f5c46b]" />
      {label}
    </span>
  )
}
