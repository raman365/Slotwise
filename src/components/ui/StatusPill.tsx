import type { AppointmentStatus } from '../../types'
import { STATUS_META } from '../../lib/status'
import { cn } from '../../lib/cn'

const STYLES: Record<AppointmentStatus, string> = {
  confirmed: 'bg-st-confirmed text-st-confirmed-ink',
  scheduled: 'bg-st-scheduled text-white',
  in_progress: 'bg-st-progress text-white',
  pending: 'bg-st-pending text-st-pending-ink',
  cancelled: 'bg-st-cancelled text-white',
  no_show: 'bg-st-noshow text-white',
  completed: 'bg-st-completed/10 text-st-completed ring-1 ring-inset ring-st-completed/40',
}

export function StatusPill({ status, className }: { status: AppointmentStatus; className?: string }) {
  const meta = STATUS_META[status]
  return (
    <span
      title={meta.hint}
      className={cn(
        'inline-flex h-[22px] shrink-0 items-center rounded-md px-2 text-[11px] leading-none font-semibold whitespace-nowrap',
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
