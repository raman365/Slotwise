/**
 * Helpers for the booking wizard. Pure, so the "Any available" choice and the
 * day availability are tested without rendering anything.
 */
import { addDays, startOfDay } from 'date-fns'
import type { Appointment, ID, Patient, Service, Staff } from '../types'
import { getAvailableSlots, getAvailableSlotsForAny, isBlocking, type Slot, type SlotContext } from './scheduling'
import { fmt } from './dates'

/** How far ahead people can book. */
export const BOOKING_HORIZON_DAYS = 60

/** Active staff who can deliver the service. */
export function eligibleStaff(staff: Staff[], serviceId: ID): Staff[] {
  return staff.filter((s) => s.active && s.serviceIds.includes(serviceId))
}

/** The earliest free slot from `from` onwards, looking `days` ahead. */
export function firstAvailable(staffList: Staff[], service: Service, from: Date, days: number, ctx: SlotContext): Slot | null {
  for (let i = 0; i < days; i++) {
    const slots = getAvailableSlotsForAny(staffList, service, addDays(startOfDay(from), i), ctx)
    if (slots[0]) return slots[0]
  }
  return null
}

/** Days (yyyy-MM-dd) between `from` and `from + days` that have at least one free slot. */
export function availableDays(staffList: Staff[], service: Service, from: Date, days: number, ctx: SlotContext): Set<string> {
  const out = new Set<string>()
  for (let i = 0; i < days; i++) {
    const day = addDays(startOfDay(from), i)
    if (staffList.some((s) => getAvailableSlots(s, service, day, ctx).length > 0)) out.add(fmt.iso(day))
  }
  return out
}

export interface TimeOption {
  /** HH:mm */
  time: string
  start: Date
  end: Date
  /** Staff free at this time, in the order given. */
  staffIds: ID[]
}

/** Collapse slots from several staff into one option per start time. */
export function groupSlotsByTime(slots: Slot[]): TimeOption[] {
  const byTime = new Map<string, TimeOption>()
  for (const s of slots) {
    const time = fmt.time(s.start)
    const existing = byTime.get(time)
    if (existing) existing.staffIds.push(s.staffId)
    else byTime.set(time, { time, start: s.start, end: s.end, staffIds: [s.staffId] })
  }
  return [...byTime.values()].sort((a, b) => a.start.getTime() - b.start.getTime())
}

/**
 * For "Any available": of the staff free at that time, pick whoever has the
 * fewest booked minutes that day, so work is spread evenly. Ties keep the
 * order given.
 */
export function pickStaffForSlot(staffIds: ID[], appointments: Appointment[], day: Date): ID | null {
  if (staffIds.length === 0) return null
  const key = fmt.iso(day)
  const load = new Map<ID, number>(staffIds.map((id) => [id, 0]))
  for (const a of appointments) {
    if (!load.has(a.staffId) || !isBlocking(a.status) || fmt.iso(a.start) !== key) continue
    load.set(a.staffId, (load.get(a.staffId) ?? 0) + (Date.parse(a.end) - Date.parse(a.start)) / 60_000)
  }
  let best = staffIds[0] as ID
  for (const id of staffIds) if ((load.get(id) ?? 0) < (load.get(best) ?? 0)) best = id
  return best
}

export type DayPart = 'Morning' | 'Afternoon' | 'Evening'

export function dayPart(time: string): DayPart {
  const h = Number(time.slice(0, 2))
  if (h < 12) return 'Morning'
  if (h < 17) return 'Afternoon'
  return 'Evening'
}

/** Someone booking online who already has a record: same email and date of birth. */
export function findMatchingPatient(patients: Patient[], details: { email: string; dateOfBirth: string }): Patient | undefined {
  const email = details.email.trim().toLowerCase()
  if (!email) return undefined
  return patients.find((p) => p.email.toLowerCase() === email && p.dateOfBirth === details.dateOfBirth)
}
