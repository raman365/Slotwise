import type { AppointmentStatus } from '../types'

export interface StatusMeta {
  label: string
  /** What the status means, shown as a tooltip and in filters. */
  hint: string
}

export const STATUS_META: Record<AppointmentStatus, StatusMeta> = {
  pending: { label: 'Pending', hint: 'Requested online, waiting for the clinic to accept' },
  scheduled: { label: 'Scheduled', hint: 'Booked, waiting for confirmation' },
  confirmed: { label: 'Confirmed', hint: 'Booked and confirmed attendance' },
  in_progress: { label: 'In Progress', hint: 'Checked in and being seen now' },
  completed: { label: 'Completed', hint: 'Seen and finished' },
  cancelled: { label: 'Cancelled', hint: 'Cancelled, the slot is free again' },
  no_show: { label: 'No Show', hint: 'Did not attend' },
}

/**
 * Status flow:
 *   Pending -> Scheduled or Confirmed -> In Progress -> Completed
 * with Cancelled (before the visit) and No Show (at the visit) as exits.
 */
export const NEXT_STATUSES: Record<AppointmentStatus, AppointmentStatus[]> = {
  pending: ['scheduled', 'confirmed', 'cancelled'],
  scheduled: ['confirmed', 'in_progress', 'cancelled', 'no_show'],
  confirmed: ['in_progress', 'cancelled', 'no_show'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
  no_show: [],
}

export function canTransition(from: AppointmentStatus, to: AppointmentStatus): boolean {
  return from === to || NEXT_STATUSES[from].includes(to)
}

/** Appointments that can still be moved or edited. */
export function isOpen(status: AppointmentStatus): boolean {
  return status === 'pending' || status === 'scheduled' || status === 'confirmed'
}

export const ACTION_LABELS: Partial<Record<AppointmentStatus, string>> = {
  scheduled: 'Accept',
  confirmed: 'Confirm',
  in_progress: 'Check in',
  completed: 'Complete',
  cancelled: 'Cancel appointment',
  no_show: 'Mark as no show',
}

/** How early someone can be checked in before their start time. */
export const CHECK_IN_WINDOW_MIN = 60

/**
 * Next statuses that make sense right now: nobody can be checked in days
 * ahead or marked as a no show before their appointment has started.
 */
export function nextStatusesAt(a: { status: AppointmentStatus; start: string }, now: Date = new Date()): AppointmentStatus[] {
  const minutesUntil = (new Date(a.start).getTime() - now.getTime()) / 60_000
  return NEXT_STATUSES[a.status].filter((s) => {
    if (s === 'in_progress') return minutesUntil <= CHECK_IN_WINDOW_MIN
    if (s === 'no_show') return minutesUntil <= 0
    return true
  })
}
