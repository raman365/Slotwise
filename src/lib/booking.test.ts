import { describe, expect, it } from 'vitest'
import type { Appointment, Service, Staff } from '../types'
import { weekHours } from '../data/seed'
import { availableDays, dayPart, findMatchingPatient, firstAvailable, groupSlotsByTime, pickStaffForSlot } from './booking'
import { getAvailableSlotsForAny } from './scheduling'

// Monday 7 December 2026
const MON = new Date(2026, 11, 7)
const service: Service = {
  id: 'svc', name: 'Check-Up', description: '', durationMin: 30, bufferMin: 0, color: 'mint', icon: 'stethoscope',
}
const weekdays = weekHours(Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, { start: '09:00', end: '10:00' }])))
const mk = (id: string): Staff => ({
  id, name: id, role: 'GP', email: '', phone: '', workingHours: weekdays, serviceIds: ['svc'], active: true,
})
const a = mk('a')
const b = mk('b')
const appt = (id: string, staffId: string, start: string, end: string): Appointment => ({
  id, patientId: 'p', staffId, serviceId: 'svc', start: new Date(`2026-12-07T${start}:00`).toISOString(),
  end: new Date(`2026-12-07T${end}:00`).toISOString(), status: 'confirmed', notes: '', source: 'admin',
  createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
})
const ctx = (appointments: Appointment[] = []) => ({
  appointments, services: [service], slotIntervalMin: 30, now: new Date(2026, 11, 6, 12, 0),
})

describe('Any available', () => {
  it('lists each time once with every free staff member', () => {
    const options = groupSlotsByTime(getAvailableSlotsForAny([a, b], service, MON, ctx([appt('x', 'a', '09:00', '09:30')])))
    expect(options.map((o) => [o.time, o.staffIds])).toEqual([
      ['09:00', ['b']],
      ['09:30', ['a', 'b']],
    ])
  })

  it('gives the slot to whoever has the least booked that day', () => {
    const appointments = [appt('x', 'a', '09:00', '09:30')]
    expect(pickStaffForSlot(['a', 'b'], appointments, MON)).toBe('b')
    expect(pickStaffForSlot(['a', 'b'], [], MON)).toBe('a')
    expect(pickStaffForSlot([], [], MON)).toBeNull()
  })
})

describe('availability lookahead', () => {
  it('skips the weekend and full days to find the first free slot', () => {
    // Saturday: nobody works until Monday; Monday is full for both.
    const full = [appt('1', 'a', '09:00', '10:00'), appt('2', 'b', '09:00', '10:00')]
    const sat = new Date(2026, 11, 5)
    const slot = firstAvailable([a, b], service, sat, 14, { ...ctx(full), now: new Date(2026, 11, 5, 8) })
    expect(slot?.start).toEqual(new Date(2026, 11, 8, 9, 0))
  })

  it('marks only days with a free slot', () => {
    const days = availableDays([a], service, new Date(2026, 11, 5), 7, { ...ctx(), now: new Date(2026, 11, 5, 8) })
    expect([...days]).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'])
  })
})

describe('small helpers', () => {
  it('names the part of the day', () => {
    expect([dayPart('09:15'), dayPart('12:00'), dayPart('17:30')]).toEqual(['Morning', 'Afternoon', 'Evening'])
  })
  it('matches returning people by email and date of birth only', () => {
    const p = { id: 'p1', email: 'Sam@Example.com', dateOfBirth: '1990-01-02' } as never
    expect(findMatchingPatient([p], { email: 'sam@example.com ', dateOfBirth: '1990-01-02' })).toBe(p)
    expect(findMatchingPatient([p], { email: 'sam@example.com', dateOfBirth: '1990-01-03' })).toBeUndefined()
  })
})
