/**
 * Pure report maths. Every number on the Reports and Dashboard screens comes
 * from these functions, computed from the appointments themselves.
 */
import {
  addDays,
  differenceInCalendarDays,
  eachDayOfInterval,
  eachMonthOfInterval,
  eachWeekOfInterval,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  max as maxDate,
  min as minDate,
  startOfDay,
  startOfMonth,
  subDays,
} from 'date-fns'
import { enGB } from 'date-fns/locale'
import type { Appointment, Staff, WeekHours } from '../types'
import { getWorkingWindow, isBlocking } from './scheduling'
import { WEEK_OPTIONS } from './dates'

export interface DateRange {
  start: Date
  end: Date
}

/** Normalise to whole days: start of the first day to end of the last day. */
export function dayRange(start: Date, end: Date): DateRange {
  return { start: startOfDay(start), end: endOfDay(end) }
}

export function inRange(a: Pick<Appointment, 'start'>, range: DateRange): boolean {
  const t = new Date(a.start).getTime()
  return t >= range.start.getTime() && t <= range.end.getTime()
}

export function rangeDays(range: DateRange): number {
  return differenceInCalendarDays(range.end, range.start) + 1
}

/** The period of equal length that ends the day before `range` starts. */
export function previousPeriod(range: DateRange): DateRange {
  const days = rangeDays(range)
  const end = endOfDay(subDays(startOfDay(range.start), 1))
  const start = startOfDay(subDays(range.start, days))
  return { start, end }
}

export interface Totals {
  total: number
  completed: number
  cancelled: number
  noShow: number
}

export function countTotals(appointments: Appointment[], range: DateRange): Totals {
  const t: Totals = { total: 0, completed: 0, cancelled: 0, noShow: 0 }
  for (const a of appointments) {
    if (!inRange(a, range)) continue
    t.total++
    if (a.status === 'completed') t.completed++
    else if (a.status === 'cancelled') t.cancelled++
    else if (a.status === 'no_show') t.noShow++
  }
  return t
}

/** Percentage change from previous to current. Null when there is nothing to compare with. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / previous) * 100
}

export function cancellationRate(t: Totals): number {
  return t.total === 0 ? 0 : t.cancelled / t.total
}

export interface Comparison {
  current: number
  previous: number
  /** Percent change, or null when the previous value is zero. */
  change: number | null
}

export interface TotalsComparison {
  total: Comparison
  completed: Comparison
  cancelled: Comparison
  noShow: Comparison
  /** Rates are 0..1; `changePoints` is the difference in percentage points. */
  cancellationRate: { current: number; previous: number; changePoints: number }
}

function compare(current: number, previous: number): Comparison {
  return { current, previous, change: percentChange(current, previous) }
}

export function compareTotals(appointments: Appointment[], range: DateRange): TotalsComparison {
  const cur = countTotals(appointments, range)
  const prev = countTotals(appointments, previousPeriod(range))
  const rateCur = cancellationRate(cur)
  const ratePrev = cancellationRate(prev)
  return {
    total: compare(cur.total, prev.total),
    completed: compare(cur.completed, prev.completed),
    cancelled: compare(cur.cancelled, prev.cancelled),
    noShow: compare(cur.noShow, prev.noShow),
    cancellationRate: {
      current: rateCur,
      previous: ratePrev,
      changePoints: (rateCur - ratePrev) * 100,
    },
  }
}

/** Minutes the given staff could see people in the range (their working windows). */
export function availableMinutes(staff: Staff[], range: DateRange, openingHours?: WeekHours): number {
  let total = 0
  for (const day of eachDayOfInterval(range)) {
    for (const s of staff) {
      if (!s.active) continue
      const w = getWorkingWindow(s, day, openingHours)
      if (w) total += (w.end.getTime() - w.start.getTime()) / 60_000
    }
  }
  return total
}

/** Minutes booked for the given staff in the range. Cancelled appointments do not count. */
export function bookedMinutes(appointments: Appointment[], staff: Staff[], range: DateRange): number {
  const ids = new Set(staff.filter((s) => s.active).map((s) => s.id))
  let total = 0
  for (const a of appointments) {
    if (!ids.has(a.staffId) || !isBlocking(a.status) || !inRange(a, range)) continue
    total += (new Date(a.end).getTime() - new Date(a.start).getTime()) / 60_000
  }
  return total
}

/** Utilisation = booked minutes / available minutes, as 0..1. */
export function utilisation(
  appointments: Appointment[],
  staff: Staff[],
  range: DateRange,
  openingHours?: WeekHours,
): number {
  const available = availableMinutes(staff, range, openingHours)
  if (available === 0) return 0
  return Math.min(1, bookedMinutes(appointments, staff, range) / available)
}

export type Granularity = 'day' | 'week' | 'month'

export interface VolumePoint {
  key: string
  label: string
  start: Date
  end: Date
  total: number
  completed: number
  cancelled: number
  noShow: number
}

/** Appointment counts bucketed by day, week (Monday start) or month across the range. */
export function volumeSeries(
  appointments: Appointment[],
  range: DateRange,
  granularity: Granularity,
): VolumePoint[] {
  const buckets: { start: Date; end: Date; label: string }[] = []
  if (granularity === 'day') {
    for (const d of eachDayOfInterval(range)) {
      buckets.push({ start: startOfDay(d), end: endOfDay(d), label: format(d, 'EEE d', { locale: enGB }) })
    }
  } else if (granularity === 'week') {
    for (const w of eachWeekOfInterval(range, WEEK_OPTIONS)) {
      buckets.push({
        start: maxDate([w, range.start]),
        end: minDate([endOfWeek(w, WEEK_OPTIONS), range.end]),
        label: format(w, 'd MMM', { locale: enGB }),
      })
    }
  } else {
    for (const m of eachMonthOfInterval(range)) {
      buckets.push({
        start: maxDate([startOfMonth(m), range.start]),
        end: minDate([endOfMonth(m), range.end]),
        label: format(m, 'MMM yyyy', { locale: enGB }),
      })
    }
  }
  return buckets.map((b) => {
    const t = countTotals(appointments, { start: b.start, end: b.end })
    return { key: b.start.toISOString(), ...b, ...t }
  })
}

/** Per staff utilisation for the range, highest first. */
export function utilisationByStaff(
  appointments: Appointment[],
  staff: Staff[],
  range: DateRange,
  openingHours?: WeekHours,
): { staff: Staff; value: number; booked: number; available: number }[] {
  return staff
    .filter((s) => s.active)
    .map((s) => {
      const available = availableMinutes([s], range, openingHours)
      const booked = bookedMinutes(appointments, [s], range)
      return { staff: s, booked, available, value: available ? Math.min(1, booked / available) : 0 }
    })
    .sort((a, b) => b.value - a.value)
}

/** Convenience: the range [today - (days - 1), today]. */
export function lastNDays(days: number, today: Date = new Date()): DateRange {
  return dayRange(addDays(today, -(days - 1)), today)
}

/** Appointments per service in the range (cancelled excluded), most booked first. */
export function serviceMix(
  appointments: Appointment[],
  services: { id: string; name: string }[],
  range: DateRange,
): { id: string; name: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const a of appointments) {
    if (!isBlocking(a.status) || !inRange(a, range)) continue
    counts.set(a.serviceId, (counts.get(a.serviceId) ?? 0) + 1)
  }
  return services
    .map((s) => ({ id: s.id, name: s.name, count: counts.get(s.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

/**
 * True when the range starts before the earliest appointment on record, so
 * any comparison with it would be measuring missing data, not a real change.
 */
export function startsBeforeData(range: DateRange, appointments: Pick<Appointment, 'start'>[]): boolean {
  if (appointments.length === 0) return true
  const first = Math.min(...appointments.map((a) => new Date(a.start).getTime()))
  return range.start.getTime() < startOfDay(new Date(first)).getTime()
}
