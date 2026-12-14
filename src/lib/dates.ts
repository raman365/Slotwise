import { format, isSameDay, startOfWeek, endOfWeek } from 'date-fns'
import { enGB } from 'date-fns/locale'
import type { TimeOfDay } from '../types'

/** UK conventions: weeks start on Monday, 24-hour clock. */
export const WEEK_OPTIONS = { weekStartsOn: 1 as const, locale: enGB }

export type DateInput = Date | string | number

export function toDate(value: DateInput): Date {
  return value instanceof Date ? value : new Date(value)
}

/** "09:30" -> 570 */
export function timeToMinutes(time: TimeOfDay): number {
  const [h = '0', m = '0'] = time.split(':')
  return Number(h) * 60 + Number(m)
}

/** 570 -> "09:30" */
export function minutesToTime(minutes: number): TimeOfDay {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Minutes since local midnight for a date. */
export function minutesOfDay(value: DateInput): number {
  const d = toDate(value)
  return d.getHours() * 60 + d.getMinutes()
}

/** The given day at a number of minutes after midnight (local time). */
export function atMinutes(day: DateInput, minutes: number): Date {
  // The Date constructor normalises overflowing minutes in local time,
  // which keeps wall-clock times right on daylight saving change days.
  const d = toDate(day)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minutes)
}

/** The given day at "HH:mm". */
export function atTime(day: DateInput, time: TimeOfDay): Date {
  return atMinutes(day, timeToMinutes(time))
}

function f(value: DateInput, pattern: string): string {
  return format(toDate(value), pattern, { locale: enGB })
}

export const fmt = {
  /** 09:30 */
  time: (v: DateInput) => f(v, 'HH:mm'),
  /** 09:30-10:00 */
  timeRange: (a: DateInput, b: DateInput) => `${f(a, 'HH:mm')}-${f(b, 'HH:mm')}`,
  /** 14 Mar 1988 */
  date: (v: DateInput) => f(v, 'd MMM yyyy'),
  /** 14/03/1988 */
  dateNumeric: (v: DateInput) => f(v, 'dd/MM/yyyy'),
  /** Mon 5 Aug */
  dayShort: (v: DateInput) => f(v, 'EEE d MMM'),
  /** Monday 5 August */
  dayLong: (v: DateInput) => f(v, 'EEEE d MMMM'),
  /** Monday 5 August 2024 */
  dayFull: (v: DateInput) => f(v, 'EEEE d MMMM yyyy'),
  /** Fri, 9 Aug 2024 */
  dayWithYear: (v: DateInput) => f(v, 'EEE, d MMM yyyy'),
  /** August 2024 */
  month: (v: DateInput) => f(v, 'MMMM yyyy'),
  /** Mon */
  weekdayShort: (v: DateInput) => f(v, 'EEE'),
  /** Mon 5 Aug, 09:30 */
  dayTime: (v: DateInput) => f(v, 'EEE d MMM, HH:mm'),
  /** yyyy-MM-dd, for inputs and keys */
  iso: (v: DateInput) => f(v, 'yyyy-MM-dd'),
}

/** "5 Aug to 11 Aug 2024", collapsing the month or year when shared. */
export function formatDateRange(a: DateInput, b: DateInput): string {
  const s = toDate(a)
  const e = toDate(b)
  if (isSameDay(s, e)) return fmt.dayFull(s)
  const sameYear = s.getFullYear() === e.getFullYear()
  const left = sameYear ? f(s, 'd MMM') : f(s, 'd MMM yyyy')
  return `${left} to ${f(e, 'd MMM yyyy')}`
}

export function weekBounds(day: DateInput): { start: Date; end: Date } {
  const d = toDate(day)
  return { start: startOfWeek(d, WEEK_OPTIONS), end: endOfWeek(d, WEEK_OPTIONS) }
}

export function ageOn(dateOfBirth: string, on: Date = new Date()): number {
  const dob = new Date(`${dateOfBirth}T00:00:00`)
  let age = on.getFullYear() - dob.getFullYear()
  const m = on.getMonth() - dob.getMonth()
  if (m < 0 || (m === 0 && on.getDate() < dob.getDate())) age--
  return age
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours()
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

/** "14/03/1988" (or 14-3-1988, 14.03.1988) to "1988-03-14"; null when not a real date. */
export function parseUkDate(input: string): string | null {
  const m = input.trim().match(/^(\d{1,2})[/.\-\s](\d{1,2})[/.\-\s](\d{4})$/)
  if (!m) return null
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(year, month - 1, day)
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** "1988-03-14" to "14/03/1988" for editing. */
export function formatUkDate(iso: string): string {
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${d}/${m}/${y}` : ''
}
