import type { AppointmentStatus } from '../../types'
import { STATUS_META } from '../../lib/status'
import { cn } from '../../lib/cn'

const STYLES: Record<AppointmentStatus, string> = {
  confirmed: 'bg-st-confirmed/10 text-st-confirmed',
  scheduled: 'bg-st-scheduled/10 text-st-scheduled',
  in_progress: 'bg-st-progress/10 text-st-progress',
  pending: 'bg-st-pending/10 text-st-pending',
  cancelled: 'bg-st-cancelled/10 text-st-cancelled',
  no_show: 'bg-st-noshow/10 text-st-noshow',
  completed: 'bg-st-completed/10 text-st-completed',
}

export function StatusPill({ status, className }: { status: AppointmentStatus; className?: string }) {
  const meta = STATUS_META[status]
  return (
    <span
      title={meta.hint}
      className={cn(
        'inline-flex h-5 shrink-0 items-center rounded px-1.5 text-[11px] leading-none font-medium whitespace-nowrap',
        STYLES[status],
        className,
      )}
    >
      {meta.label}
    </span>
  )
}

/** Small dot in the status colour, for legends and compact lists. */
export function StatusDot({ status, className }: { status: AppointmentStatus; className?: string }) {
  const dot: Record<AppointmentStatus, string> = {
    confirmed: 'bg-st-confirmed',
    scheduled: 'bg-st-scheduled',
    in_progress: 'bg-st-progress',
    pending: 'bg-st-pending',
    cancelled: 'bg-st-cancelled',
    no_show: 'bg-st-noshow',
    completed: 'bg-st-completed',
  }
  return <span aria-hidden className={cn('inline-block size-2 rounded-full', dot[status], className)} />
}
