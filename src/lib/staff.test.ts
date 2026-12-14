import { describe, expect, it } from 'vitest'
import type { Appointment, Staff } from '../types'
import { weekHours } from '../data/seed'
import { appointmentsOutsideHours, timeChoices, validateWeekHours, weeklyHours } from './staff'

const hours = weekHours({ 1: { start: '09:00', end: '17:00' }, 3: { start: '09:00', end: '12:30' } })
const staff: Staff = {
  id: 's', name: 'Dr Test', role: 'GP', email: 'a@example.com', phone: '', workingHours: hours, serviceIds: [], active: true,
}
const appt = (id: string, start: string, end: string, status: Appointment['status'] = 'confirmed'): Appointment => ({
  id, patientId: 'p', staffId: 's', serviceId: 'x', start: new Date(start).toISOString(), end: new Date(end).toISOString(),
  status, notes: '', source: 'admin', createdAt: '', updatedAt: '',
})

describe('staff helpers', () => {
  it('adds up weekly hours', () => {
    expect(weeklyHours(hours)).toBe(11.5)
  })

  it('finds upcoming open appointments the new hours no longer cover', () => {
    const now = new Date('2026-12-06T12:00:00')
    const list = [
      appt('inside', '2026-12-07T10:00:00', '2026-12-07T10:30:00'),
      appt('late', '2026-12-09T12:15:00', '2026-12-09T12:45:00'),
      appt('dayoff', '2026-12-08T10:00:00', '2026-12-08T10:30:00'),
      appt('cancelled', '2026-12-08T11:00:00', '2026-12-08T11:30:00', 'cancelled'),
      appt('past', '2026-12-01T19:00:00', '2026-12-01T19:30:00'),
    ]
    expect(appointmentsOutsideHours(staff, list, now).map((a) => a.id)).toEqual(['late', 'dayoff'])
  })

  it('flags days that finish before they start', () => {
    expect(validateWeekHours(weekHours({ 2: { start: '10:00', end: '09:00' } }))).toEqual({ 2: 'Finish time must be after start time' })
    expect(timeChoices(30, 8 * 60, 9 * 60)).toEqual(['08:00', '08:30', '09:00'])
  })
})
