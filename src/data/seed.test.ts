import { describe, expect, it } from 'vitest'
import { differenceInCalendarDays } from 'date-fns'
import { generateSeed, PAST_DAYS, FUTURE_DAYS } from './seed'
import { findConflicts, getWorkingWindow, toBookings } from '../lib/scheduling'
import { databaseSchema } from './schema'

const NOW = new Date(2026, 11, 14, 10, 20) // Mon 14 Dec 2026, 10:20

describe('generateSeed', () => {
  const db = generateSeed(NOW)

  it('is deterministic for the same moment', () => {
    expect(generateSeed(NOW)).toEqual(db)
  })

  it('produces the expected shape and passes schema validation', () => {
    expect(db.staff).toHaveLength(5)
    expect(db.services.map((s) => [s.name, s.durationMin])).toEqual([
      ['General Check-Up', 30],
      ['Heart Check-Up', 45],
      ['Physical Control', 60],
      ['Dental Check-Up', 30],
      ['Child Check-Up', 30],
      ['Dermatology', 30],
    ])
    expect(db.patients).toHaveLength(40)
    expect(db.appointments.length).toBeGreaterThanOrEqual(170)
    expect(db.appointments.length).toBeLessThanOrEqual(190)
    expect(databaseSchema.safeParse(db).success).toBe(true)
  })

  it('uses fictional contact details', () => {
    for (const p of db.patients) {
      expect(p.email).toMatch(/@example\.com$/)
      expect(p.phone).toMatch(/^07700 900\d{3}$/)
    }
  })

  it('keeps appointments inside the window around today', () => {
    for (const a of db.appointments) {
      const offset = differenceInCalendarDays(new Date(a.start), NOW)
      expect(offset).toBeGreaterThanOrEqual(-PAST_DAYS)
      expect(offset).toBeLessThanOrEqual(FUTURE_DAYS)
    }
  })

  it('never double books staff or patients and stays within working hours', () => {
    const bookings = toBookings(db.appointments, db.services)
    // A cancelled appointment frees its slot, so only live bookings must not clash.
    for (const b of bookings.filter((x) => x.status !== 'cancelled')) {
      expect(findConflicts(b, bookings)).toEqual([])
      const staff = db.staff.find((s) => s.id === b.staffId)!
      const window = getWorkingWindow(staff, b.start, db.settings.openingHours)
      expect(window).not.toBeNull()
      expect(new Date(b.start).getTime()).toBeGreaterThanOrEqual(window!.start.getTime())
      expect(new Date(b.end).getTime()).toBeLessThanOrEqual(window!.end.getTime())
    }
  })

  it('gives past appointments a realistic outcome mix', () => {
    const past = db.appointments.filter((a) => new Date(a.end) <= NOW)
    const share = (s: string) => past.filter((a) => a.status === s).length / past.length
    expect(past.every((a) => ['completed', 'cancelled', 'no_show'].includes(a.status))).toBe(true)
    expect(share('completed')).toBeGreaterThan(0.65)
    expect(share('cancelled')).toBeGreaterThan(0.03)
    expect(share('no_show')).toBeGreaterThan(0.02)
  })

  it('never leaves future appointments completed', () => {
    const future = db.appointments.filter((a) => new Date(a.start) > NOW)
    expect(future.some((a) => ['completed', 'no_show', 'in_progress'].includes(a.status))).toBe(false)
  })
})
