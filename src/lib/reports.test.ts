import { describe, expect, it } from 'vitest'
import type { Appointment, Staff } from '../types'
import { weekHours } from '../data/seed'
import { generateSeed } from '../data/seed'
import {
  availableMinutes,
  bookedMinutes,
  compareTotals,
  countTotals,
  dayRange,
  percentChange,
  previousPeriod,
  serviceMix,
  startsBeforeData,
  utilisation,
  utilisationByStaff,
  volumeSeries,
} from './reports'

let seq = 0
const appt = (day: string, start: string, end: string, status: Appointment['status'], staffId = 'a'): Appointment => ({
  id: `r${++seq}`,
  patientId: 'p',
  staffId,
  serviceId: 'svc',
  start: new Date(`${day}T${start}:00`).toISOString(),
  end: new Date(`${day}T${end}:00`).toISOString(),
  status,
  notes: '',
  source: 'admin',
  createdAt: '',
  updatedAt: '',
})

const staffMember = (id: string, active = true): Staff => ({
  id,
  name: id,
  role: 'GP',
  email: `${id}@example.com`,
  phone: '',
  // Monday and Tuesday, 4 hours each.
  workingHours: weekHours({ 1: { start: '09:00', end: '13:00' }, 2: { start: '09:00', end: '13:00' } }),
  serviceIds: ['svc'],
  active,
})

// Week of Monday 7 December 2026, and the week before.
const week = dayRange(new Date(2026, 11, 7), new Date(2026, 11, 13))
const list = [
  appt('2026-12-07', '09:00', '10:00', 'completed'),
  appt('2026-12-07', '10:00', '10:30', 'cancelled'),
  appt('2026-12-08', '09:00', '09:30', 'no_show'),
  appt('2026-12-08', '11:00', '12:00', 'confirmed', 'b'),
  // previous week
  appt('2026-11-30', '09:00', '09:30', 'completed'),
  appt('2026-12-01', '09:00', '09:30', 'cancelled'),
  // outside both
  appt('2026-12-20', '09:00', '09:30', 'completed'),
]

describe('report totals', () => {
  it('counts each status inside the range only', () => {
    expect(countTotals(list, week)).toEqual({ total: 4, completed: 1, cancelled: 1, noShow: 1 })
  })

  it('compares with the period of equal length just before', () => {
    expect(previousPeriod(week)).toEqual(dayRange(new Date(2026, 10, 30), new Date(2026, 11, 6)))
    const c = compareTotals(list, week)
    expect(c.total).toEqual({ current: 4, previous: 2, change: 100 })
    expect(c.completed.change).toBe(0)
    expect(c.noShow).toEqual({ current: 1, previous: 0, change: null })
    // 1 of 4 cancelled now, 1 of 2 before: down 25 percentage points.
    expect(c.cancellationRate.current).toBe(0.25)
    expect(c.cancellationRate.changePoints).toBeCloseTo(-25)
  })

  it('percent change handles zero', () => {
    expect(percentChange(0, 0)).toBe(0)
    expect(percentChange(3, 0)).toBeNull()
    expect(percentChange(5, 10)).toBe(-50)
  })

  it('volume buckets add up to the range total', () => {
    const days = volumeSeries(list, week, 'day')
    expect(days).toHaveLength(7)
    expect(days.reduce((s, p) => s + p.total, 0)).toBe(4)
    expect(days[0]).toMatchObject({ label: 'Mon 7', total: 2, completed: 1, cancelled: 1 })
    const month = dayRange(new Date(2026, 10, 15), new Date(2026, 11, 31))
    const weeks = volumeSeries(list, month, 'week')
    const months = volumeSeries(list, month, 'month')
    expect(weeks.reduce((s, p) => s + p.total, 0)).toBe(countTotals(list, month).total)
    expect(months.map((m) => m.label)).toEqual(['Nov 2026', 'Dec 2026'])
    expect(months.reduce((s, p) => s + p.total, 0)).toBe(7)
  })

  it('ranks services and leaves cancellations out', () => {
    expect(serviceMix(list, [{ id: 'svc', name: 'Check' }, { id: 'none', name: 'Unused' }], week)).toEqual([
      { id: 'svc', name: 'Check', count: 3 },
      { id: 'none', name: 'Unused', count: 0 },
    ])
  })

  it('knows when a comparison period reaches back before the data', () => {
    expect(startsBeforeData(previousPeriod(week), list)).toBe(false)
    expect(startsBeforeData(dayRange(new Date(2026, 10, 1), new Date(2026, 10, 7)), list)).toBe(true)
  })
})

describe('utilisation', () => {
  const a = staffMember('a')
  const b = staffMember('b')

  it('available minutes come from working hours, inactive staff count for nothing', () => {
    expect(availableMinutes([a], week)).toBe(8 * 60)
    expect(availableMinutes([a, b], week)).toBe(16 * 60)
    expect(availableMinutes([staffMember('c', false)], week)).toBe(0)
    // Opening hours narrow the window: 10:00 to 12:00 on both days.
    const opening = weekHours({ 1: { start: '10:00', end: '12:00' }, 2: { start: '10:00', end: '12:00' } })
    expect(availableMinutes([a], week, opening)).toBe(4 * 60)
  })

  it('booked minutes skip cancellations but count no shows', () => {
    expect(bookedMinutes(list, [a], week)).toBe(60 + 30)
    expect(bookedMinutes(list, [a, b], week)).toBe(60 + 30 + 60)
  })

  it('is booked over available, per person and overall', () => {
    expect(utilisation(list, [a], week)).toBeCloseTo(90 / 480)
    expect(utilisation(list, [a, b], week)).toBeCloseTo(150 / 960)
    expect(utilisation(list, [], week)).toBe(0)
    const rows = utilisationByStaff(list, [a, b], week)
    expect(rows.map((r) => [r.staff.id, r.booked, r.available])).toEqual([
      ['a', 90, 480],
      ['b', 60, 480],
    ])
  })

  it('stays within 0 to 1 on real seed data', () => {
    const db = generateSeed(new Date(2026, 11, 14, 9, 0))
    const range = dayRange(new Date(2026, 10, 2), new Date(2026, 11, 14))
    const u = utilisation(db.appointments, db.staff, range, db.settings.openingHours)
    expect(u).toBeGreaterThan(0)
    expect(u).toBeLessThanOrEqual(1)
    const t = countTotals(db.appointments, range)
    expect(t.completed + t.cancelled + t.noShow).toBeLessThanOrEqual(t.total)
  })
})
