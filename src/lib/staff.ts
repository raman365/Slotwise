import type { Appointment, DayHours, Staff, WeekHours, Weekday } from '../types'
import { WEEKDAYS } from '../types'
import { getWorkingWindow } from './scheduling'
import { isOpen } from './status'
import { minutesToTime, timeToMinutes } from './dates'

/** Hours worked in a normal week. */
export function weeklyHours(hours: WeekHours): number {
  return WEEKDAYS.reduce((sum, d) => {
    const h = hours[d]
    return h ? sum + (timeToMinutes(h.end) - timeToMinutes(h.start)) / 60 : sum
  }, 0)
}

/**
 * Upcoming, still-open appointments that would fall outside the given hours,
 * e.g. after someone's hours are shortened. They are not moved automatically.
 */
export function appointmentsOutsideHours(
  staff: Staff,
  appointments: Appointment[],
  now: Date,
  openingHours?: WeekHours,
): Appointment[] {
  return appointments.filter((a) => {
    if (a.staffId !== staff.id || !isOpen(a.status) || new Date(a.start) < now) return false
    const window = getWorkingWindow(staff, a.start, openingHours)
    return !window || new Date(a.start) < window.start || new Date(a.end) > window.end
  })
}

/** "HH:mm" choices for hour pickers. */
export function timeChoices(stepMin = 15, from = 6 * 60, to = 22 * 60): string[] {
  const out: string[] = []
  for (let m = from; m <= to; m += stepMin) out.push(minutesToTime(m))
  return out
}

export type WeekHoursErrors = Partial<Record<Weekday, string>>

export function validateWeekHours(hours: WeekHours): WeekHoursErrors {
  const errors: WeekHoursErrors = {}
  for (const d of WEEKDAYS) {
    const h: DayHours | null = hours[d]
    if (h && timeToMinutes(h.end) <= timeToMinutes(h.start)) errors[d] = 'Finish time must be after start time'
  }
  return errors
}
