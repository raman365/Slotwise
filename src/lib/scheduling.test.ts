import { describe, expect, it } from 'vitest'
import type { Appointment, Service, Staff } from '../types'
import { weekHours } from '../data/seed'
import { explainProblem, findConflicts, getAvailableSlots, getWorkingWindow, hasConflict, validateBooking, type Booking } from './scheduling'
import { fmt } from './dates'

// Monday 7 December 2026, Europe/London (see vitest.config.ts).
const MON = '2026-12-07'
const at = (time: string, day = MON) => new Date(`${day}T${time}:00`)

const checkUp: Service = {
  id: 'svc_check', name: 'Check-Up', description: '', durationMin: 30, bufferMin: 10, color: 'mint', icon: 'stethoscope',
}
const long: Service = { ...checkUp, id: 'svc_long', name: 'Long visit', durationMin: 60, bufferMin: 0 }
const services = [checkUp, long]

const dr: Staff = {
  id: 'dr',
  name: 'Dr Lee',
  role: 'GP',
  email: 'lee@example.com',
  phone: '',
  workingHours: weekHours({ 1: { start: '09:00', end: '12:00' }, 2: { start: '09:00', end: '12:00' } }),
  serviceIds: ['svc_check', 'svc_long'],
  active: true,
}

let seq = 0
function appt(start: string, end: string, extra: Partial<Appointment> = {}): Appointment {
  return {
    id: `a${++seq}`,
    patientId: 'p1',
    staffId: 'dr',
    serviceId: 'svc_check',
    start: at(start).toISOString(),
    end: at(end).toISOString(),
    status: 'confirmed',
    notes: '',
    source: 'admin',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    ...extra,
  }
}

const ctx = (appointments: Appointment[] = [], extra = {}) => ({
  appointments,
  services,
  slotIntervalMin: 15,
  now: new Date('2026-12-01T08:00:00'),
  ...extra,
})
const times = (slots: { start: Date }[]) => slots.map((s) => fmt.time(s.start))

describe('getAvailableSlots', () => {
  it('fills the working day on the slot grid and stops where the service no longer fits', () => {
    const slots = times(getAvailableSlots(dr, checkUp, MON, ctx()))
    expect(slots[0]).toBe('09:00')
    expect(slots[1]).toBe('09:15')
    // 30 minutes must end by 12:00; the buffer may run past closing.
    expect(slots.at(-1)).toBe('11:30')
    expect(slots).toHaveLength(11)
  })

  it('respects the slot interval', () => {
    expect(times(getAvailableSlots(dr, checkUp, MON, ctx([], { slotIntervalMin: 30 })))).toEqual([
      '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
    ])
  })

  it('keeps clear of existing bookings including both buffers', () => {
    // 10:00-10:30 check-up blocks the staff member until 10:40.
    const slots = times(getAvailableSlots(dr, checkUp, MON, ctx([appt('10:00', '10:30')])))
    // A new 30 min check-up plus its own 10 min buffer must end by 10:00, so 09:15 is the last before it.
    expect(slots).toContain('09:15')
    expect(slots).not.toContain('09:30')
    expect(slots).not.toContain('10:30')
    // After 10:40, the next grid time is 10:45.
    expect(slots).toContain('10:45')
  })

  it('frees the time of cancelled appointments only', () => {
    expect(getAvailableSlots(dr, checkUp, MON, ctx([appt('10:00', '10:30', { status: 'cancelled' })]))).toHaveLength(11)
    // A no show still held the time (it is only known afterwards), so it keeps blocking.
    expect(times(getAvailableSlots(dr, checkUp, MON, ctx([appt('10:00', '10:30', { status: 'no_show' })])))).not.toContain('10:00')
  })

  it('offers nothing in the past, on days off, outside opening hours, or for services not offered', () => {
    const now = at('10:05')
    expect(times(getAvailableSlots(dr, checkUp, MON, ctx([], { now })))[0]).toBe('10:15')
    expect(getAvailableSlots(dr, checkUp, '2026-12-09', ctx())).toEqual([]) // Wednesday off
    expect(getAvailableSlots({ ...dr, serviceIds: ['svc_long'] }, checkUp, MON, ctx())).toEqual([])
    expect(getAvailableSlots({ ...dr, active: false }, checkUp, MON, ctx())).toEqual([])
    const opening = weekHours({ 1: { start: '10:00', end: '11:00' } })
    expect(times(getAvailableSlots(dr, checkUp, MON, ctx([], { openingHours: opening })))).toEqual(['10:00', '10:15', '10:30'])
  })

  it('can leave a booking out, for finding it a new time', () => {
    const existing = appt('09:00', '12:00', { serviceId: 'svc_long' })
    expect(getAvailableSlots(dr, long, MON, ctx([existing]))).toEqual([])
    expect(getAvailableSlots(dr, long, MON, ctx([existing], { excludeAppointmentId: existing.id }))).toHaveLength(9)
  })

  it('keeps wall-clock times across the clocks going back in October', () => {
    const sunday = { ...dr, workingHours: weekHours({ 7: { start: '00:00', end: '04:00' } }) }
    // 25 October 2026 has 01:00 twice in London; every slot still lands on the grid.
    const slots = times(getAvailableSlots(sunday, long, '2026-10-25', ctx([], { now: new Date('2026-10-01') })))
    expect(slots[0]).toBe('00:00')
    expect(slots.every((t) => Number(t.slice(3)) % 15 === 0)).toBe(true)
  })
})

describe('conflict detection', () => {
  const booking = (start: string, end: string, extra: Partial<Booking> = {}): Booking => ({
    staffId: 'dr', patientId: 'p9', start: at(start), end: at(end), bufferMin: 0, ...extra,
  })

  it('touching appointments do not clash', () => {
    expect(hasConflict(booking('10:00', '10:30'), [booking('10:30', '11:00')])).toBe(false)
  })

  it('a buffer turns touching into a clash', () => {
    expect(hasConflict(booking('10:00', '10:30', { bufferMin: 5 }), [booking('10:30', '11:00')])).toBe(true)
    expect(hasConflict(booking('10:30', '11:00'), [booking('10:00', '10:30', { bufferMin: 5 })])).toBe(true)
  })

  it('reports staff and patient clashes separately', () => {
    const others = [
      booking('10:00', '10:30', { id: 'x' }),
      booking('10:15', '10:45', { id: 'y', staffId: 'other', patientId: 'p9' }),
      booking('10:15', '10:45', { id: 'z', staffId: 'other', patientId: 'someone' }),
    ]
    const kinds = findConflicts(booking('10:10', '10:40'), others).map((c) => [c.kind, c.with.id])
    expect(kinds).toEqual([
      ['staff', 'x'],
      ['patient', 'y'],
    ])
  })

  it('ignores the booking itself and cancelled ones', () => {
    const self = booking('10:00', '10:30', { id: 'me' })
    expect(hasConflict(self, [self, booking('10:00', '10:30', { id: 'c', status: 'cancelled' })])).toBe(false)
  })
})

describe('validateBooking explains the first problem', () => {
  const names = { staff: 'Dr Lee', service: 'Check-Up' }
  const check = (start: string, end: string, list: Appointment[] = [], day = MON) =>
    validateBooking({ staffId: 'dr', patientId: 'p2', serviceId: 'svc_check', start: at(start, day), end: at(end, day), bufferMin: 10 }, dr, {
      appointments: list,
      services,
      now: new Date('2026-12-01T08:00:00'),
    })

  it('passes a free time', () => {
    expect(check('09:00', '09:30')).toBeNull()
  })

  it('names the rule that was broken', () => {
    expect(check('12:00', '12:30')?.code).toBe('outside_hours')
    expect(check('09:00', '09:30', [], '2026-12-09')?.code).toBe('day_off')
    expect(check('09:00', '09:30', [], '2026-11-30')?.code).toBe('past')
    const problem = check('09:00', '09:30', [appt('09:35', '10:05')])
    expect(problem?.code).toBe('conflict')
    const text = explainProblem(problem!, { staffId: 'dr', start: at('09:00'), end: at('09:30'), bufferMin: 10 }, {
      ...names,
      describeBooking: () => 'Sam Smith, Check-Up',
    })
    expect(text).toMatch(/Dr Lee/)
    expect(text).toMatch(/10 minutes/)
  })
})

describe('getWorkingWindow', () => {
  it('narrows own hours to the opening hours', () => {
    const w = getWorkingWindow(dr, MON, weekHours({ 1: { start: '10:00', end: '18:00' } }))
    expect(w && [fmt.time(w.start), fmt.time(w.end)]).toEqual(['10:00', '12:00'])
    expect(getWorkingWindow(dr, MON, weekHours({}))).toBeNull()
  })
})
