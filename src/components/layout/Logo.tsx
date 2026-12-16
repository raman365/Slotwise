import { cn } from '../../lib/cn'

/** Plain text wordmark. */
export function Logo({ subtitle, className }: { subtitle?: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-baseline gap-2', className)}>
      <span className="text-[17px] font-medium tracking-[-0.01em] text-ink">Slotwise</span>
      {subtitle && <span className="text-xs text-muted">{subtitle}</span>}
    </span>
  )
}
