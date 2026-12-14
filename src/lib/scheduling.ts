/**
 * Pure scheduling rules. No React, no storage: every function takes the data it
 * needs and returns a value, which keeps them easy to test and reuse on a server.
 */
import { getISODay, isBefore } from 'date-fns'
import type { Appointment, AppointmentStatus, ID, Service, Staff, Weekday, WeekHours } from '../types'
import { atMinutes, fmt, timeToMinutes, toDate, type DateInput } from './dates'

/** Statuses that keep a slot occupied. A cancelled appointment frees its slot. */
export function isBlocking(status: AppointmentStatus): boolean {
  return status !== 'cancelled'
}

/** Anything that occupies time: an existing appointment or a proposed one. */
export interface Booking {
  id?: ID
  staffId: ID
  patientId?: ID
  start: DateInput
  end: DateInput
  status?: AppointmentStatus
  /** Minutes the staff member needs free after `end`. */
  bufferMin?: number
}

interface Interval {
  start: number
  end: number
}

function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end
}

/** Time the staff member is tied up: the appointment plus its buffer. */
function staffInterval(b: Booking): Interval {
  const start = toDate(b.start).getTime()
  const end = toDate(b.end).getTime() + (b.bufferMin ?? 0) * 60_000
  return { start, end }
}

function rawInterval(b: Booking): Interval {
  return { start: toDate(b.start).getTime(), end: toDate(b.end).getTime() }
}

/** Attach each appointment's service buffer so it can be compared as a Booking. */
export function toBookings(appointments: Appointment[], services: Service[]): Booking[] {
  const buffers = new Map(services.map((s) => [s.id, s.bufferMin]))
  return appointments.map((a) => ({
    id: a.id,
    staffId: a.staffId,
    patientId: a.patientId,
    start: a.start,
    end: a.end,
    status: a.status,
    bufferMin: buffers.get(a.serviceId) ?? 0,
  }))
}

export type ConflictKind = 'staff' | 'patient'

export interface Conflict {
  kind: ConflictKind
  with: Booking
}

/**
 * Every booking that clashes with the candidate.
 * - Staff clash: same staff member, and the two appointments (including buffers) overlap.
 * - Patient clash: same patient booked elsewhere at an overlapping time.
 * Cancelled bookings and the candidate itself (same id) are ignored.
 */
export function findConflicts(candidate: Booking, others: Booking[]): Conflict[] {
  const result: Conflict[] = []
  const candStaff = staffInterval(candidate)
  const candRaw = rawInterval(candidate)
  for (const other of others) {
    if (candidate.id && other.id === candidate.id) continue
    if (other.status && !isBlocking(other.status)) continue
    if (other.staffId === candidate.staffId && overlaps(candStaff, staffInterval(other))) {
      result.push({ kind: 'staff', with: other })
    } else if (
      candidate.patientId &&
      other.patientId === candidate.patientId &&
      overlaps(candRaw, rawInterval(other))
    ) {
      result.push({ kind: 'patient', with: other })
    }
  }
  return result
}

export function hasConflict(candidate: Booking, others: Booking[]): boolean {
  return findConflicts(candidate, others).length > 0
}

/**
 * The window a staff member can see people on a given day: their own hours,
 * narrowed to the business opening hours when those are provided.
 */
export function getWorkingWindow(
  staff: Staff,
  date: DateInput,
  openingHours?: WeekHours,
): { start: Date; end: Date } | null {
  const day = toDate(date)
  const weekday = getISODay(day) as Weekday
  const own = staff.workingHours[weekday]
  if (!own) return null
  let startMin = timeToMinutes(own.start)
  let endMin = timeToMinutes(own.end)
  if (openingHours) {
    const open = openingHours[weekday]
    if (!open) return null
    startMin = Math.max(startMin, timeToMinutes(open.start))
    endMin = Math.min(endMin, timeToMinutes(open.end))
  }
  if (endMin <= startMin) return null
  return { start: atMinutes(day, startMin), end: atMinutes(day, endMin) }
}

export interface SlotContext {
  /** Existing appointments. Any staff; only the relevant ones are considered. */
  appointments: Appointment[]
  /** All services, used to look up the buffer of existing appointments. */
  services: Service[]
  /** Granularity of start times in minutes (e.g. 15). */
  slotIntervalMin: number
  /** Business opening hours. Slots must fall inside both these and the staff hours. */
  openingHours?: WeekHours
  /** Slots that start before this moment are not offered. Defaults to the current time. */
  now?: Date
  /** Ignore this appointment, e.g. when looking for a new time for it. */
  excludeAppointmentId?: ID
}

export interface Slot {
  staffId: ID
  start: Date
  end: Date
}

/**
 * Free start times for one staff member, one service and one day.
 *
 * A slot is offered when:
 * - the staff member is active, offers the service and works that day;
 * - the appointment (without buffer) fits inside the working window;
 * - the appointment plus its own buffer does not overlap any existing
 *   appointment plus that appointment's buffer;
 * - it starts on the slot interval grid and not in the past.
 */
export function getAvailableSlots(
  staff: Staff,
  service: Service,
  date: DateInput,
  ctx: SlotContext,
): Slot[] {
  if (!staff.active || !staff.serviceIds.includes(service.id)) return []
  const window = getWorkingWindow(staff, date, ctx.openingHours)
  if (!window) return []

  const interval = Math.max(5, ctx.slotIntervalMin)
  const now = ctx.now ?? new Date()
  const durationMs = service.durationMin * 60_000
  const bufferMs = service.bufferMin * 60_000

  const busy = toBookings(
    ctx.appointments.filter(
      (a) => a.staffId === staff.id && a.id !== ctx.excludeAppointmentId && isBlocking(a.status),
    ),
    ctx.services,
  ).map(staffInterval)

  const slots: Slot[] = []
  const windowStartMin = window.start.getHours() * 60 + window.start.getMinutes()
  const firstMin = Math.ceil(windowStartMin / interval) * interval
  for (let m = firstMin; ; m += interval) {
    const start = atMinutes(window.start, m).getTime()
    const end = start + durationMs
    if (end > window.end.getTime()) break
    if (start < now.getTime()) continue
    const occupied = { start, end: end + bufferMs }
    if (busy.some((b) => overlaps(occupied, b))) continue
    slots.push({ staffId: staff.id, start: new Date(start), end: new Date(end) })
  }
  return slots
}

/** Slots across several staff members, merged and sorted by start time. */
export function getAvailableSlotsForAny(
  staffList: Staff[],
  service: Service,
  date: DateInput,
  ctx: SlotContext,
): Slot[] {
  return staffList
    .flatMap((s) => getAvailableSlots(s, service, date, ctx))
    .sort((a, b) => a.start.getTime() - b.start.getTime() || a.staffId.localeCompare(b.staffId))
}

export type BookingProblem =
  | { code: 'past' }
  | { code: 'not_offered' }
  | { code: 'inactive' }
  | { code: 'day_off'; weekday: Weekday }
  | { code: 'outside_hours'; window: { start: Date; end: Date } }
  | { code: 'conflict'; conflict: Conflict }

/**
 * Check a proposed booking against every rule. Returns null when it is fine,
 * otherwise the first problem found, so the UI can explain why it was blocked.
 */
export function validateBooking(
  candidate: Booking & { serviceId: ID },
  staff: Staff,
  ctx: Omit<SlotContext, 'slotIntervalMin'>,
): BookingProblem | null {
  const start = toDate(candidate.start)
  const end = toDate(candidate.end)
  if (isBefore(start, ctx.now ?? new Date())) return { code: 'past' }
  if (!staff.active) return { code: 'inactive' }
  if (!staff.serviceIds.includes(candidate.serviceId)) return { code: 'not_offered' }
  const window = getWorkingWindow(staff, start, ctx.openingHours)
  if (!window) return { code: 'day_off', weekday: getISODay(start) as Weekday }
  if (start < window.start || end > window.end) return { code: 'outside_hours', window }
  const others = toBookings(
    ctx.appointments.filter((a) => a.id !== ctx.excludeAppointmentId),
    ctx.services,
  )
  const [conflict] = findConflicts(candidate, others)
  if (conflict) return { code: 'conflict', conflict }
  return null
}

const WEEKDAY_NAMES: Record<Weekday, string> = {
  1: 'Mondays',
  2: 'Tuesdays',
  3: 'Wednesdays',
  4: 'Thursdays',
  5: 'Fridays',
  6: 'Saturdays',
  7: 'Sundays',
}

/** Plain-language explanation of a BookingProblem, for toasts. */
export function describeProblem(
  problem: BookingProblem,
  names: {
    /** Staff member's name, e.g. "Dr Amara Okafor". */
    staff: string
    service: string
    /** Name of the person being booked, used for their own clashes. */
    person?: string
    /** Short description of another booking, e.g. "Harry Ward, Dental Check-Up". */
    describeBooking?: (b: Booking) => string
  },
): string {
  switch (problem.code) {
    case 'past':
      return 'That time has already passed. Pick a time later than now.'
    case 'inactive':
      return `${names.staff} is not taking bookings at the moment.`
    case 'not_offered':
      return `${names.staff} does not offer ${names.service}.`
    case 'day_off':
      return `${names.staff} does not work on ${WEEKDAY_NAMES[problem.weekday]}.`
    case 'outside_hours':
      return `${names.staff} is only available ${fmt.timeRange(problem.window.start, problem.window.end)} that day.`
    case 'conflict': {
      const other = problem.conflict.with
      const detail = names.describeBooking ? ` (${names.describeBooking(other)})` : ''
      const when = fmt.timeRange(other.start, other.end)
      if (problem.conflict.kind === 'patient') {
        return `${names.person ?? 'This person'} already has an appointment at ${when}${detail}.`
      }
      return `${names.staff} is already booked at ${when}${detail}.`
    }
  }
}

/**
 * Like describeProblem, but when two appointments only clash because of a
 * buffer, says so: "needs 10 minutes between appointments".
 */
export function explainProblem(
  problem: BookingProblem,
  candidate: Booking,
  names: Parameters<typeof describeProblem>[1],
): string {
  if (problem.code === 'conflict' && problem.conflict.kind === 'staff') {
    const other = problem.conflict.with
    const raw = overlaps(rawInterval(candidate), rawInterval(other))
    if (!raw) {
      const candidateFirst = toDate(candidate.end).getTime() <= toDate(other.start).getTime()
      const buffer = candidateFirst ? (candidate.bufferMin ?? 0) : (other.bufferMin ?? 0)
      const detail = names.describeBooking ? ` (${names.describeBooking(other)})` : ''
      return `${names.staff} needs ${buffer} minutes between appointments and has another at ${fmt.timeRange(other.start, other.end)}${detail}.`
    }
  }
  return describeProblem(problem, names)
}
