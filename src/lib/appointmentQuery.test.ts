import { describe, expect, it } from 'vitest'
import { generateSeed } from '../data/seed'
import { paginate, queryAppointments } from './appointmentQuery'
import { pageList } from '../components/ui/Pagination'

const db = generateSeed(new Date(2026, 11, 14, 10, 20))
const l = {
  patientById: new Map(db.patients.map((p) => [p.id, p])),
  serviceById: new Map(db.services.map((s) => [s.id, s])),
  staffById: new Map(db.staff.map((s) => [s.id, s])),
}

describe('queryAppointments', () => {
  it('filters by status, staff and service together', () => {
    const rows = queryAppointments(db.appointments, { status: 'completed', staffId: 'stf_price', serviceId: 'svc_dental' }, l)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((a) => a.status === 'completed' && a.staffId === 'stf_price' && a.serviceId === 'svc_dental')).toBe(true)
  })

  it('searches patient name, number and service, every word must match', () => {
    const p = db.patients[3]!
    const byName = queryAppointments(db.appointments, { q: `${p.firstName.toLowerCase()} ${p.lastName}` }, l)
    expect(byName.every((a) => a.patientId === p.id)).toBe(true)
    const byCode = queryAppointments(db.appointments, { q: p.code }, l)
    expect(byCode.map((a) => a.id)).toEqual(byName.map((a) => a.id))
    const service = queryAppointments(db.appointments, { q: 'dental' }, l)
    expect(service.every((a) => a.serviceId === 'svc_dental')).toBe(true)
  })

  it('limits to the date range, inclusive', () => {
    const from = new Date(2026, 11, 1)
    const to = new Date(2026, 11, 31, 23, 59, 59)
    const rows = queryAppointments(db.appointments, { from, to }, l)
    expect(rows.every((a) => new Date(a.start) >= from && new Date(a.start) <= to)).toBe(true)
  })

  it('sorts by date ascending by default and descending on request', () => {
    const asc = queryAppointments(db.appointments, {}, l)
    expect(asc.map((a) => a.start)).toEqual([...asc.map((a) => a.start)].sort())
    const desc = queryAppointments(db.appointments, { dir: 'desc' }, l)
    expect(desc[0]?.start).toBe(asc[asc.length - 1]?.start)
  })
})

describe('paginate', () => {
  it('returns the right slice and clamps out-of-range pages', () => {
    const rows = Array.from({ length: 48 }, (_, i) => i)
    expect(paginate(rows, 1, 10)).toMatchObject({ rows: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], pages: 5 })
    expect(paginate(rows, 5, 10).rows).toEqual([40, 41, 42, 43, 44, 45, 46, 47])
    expect(paginate(rows, 9, 10).page).toBe(5)
  })
})

describe('pageList', () => {
  it('shows every page when there are few', () => {
    expect(pageList(2, 5)).toEqual([1, 2, 3, 4, 5])
  })
  it('collapses long ranges with gaps', () => {
    expect(pageList(1, 10)).toEqual([1, 2, 3, 4, null, 10])
    expect(pageList(6, 10)).toEqual([1, 2, null, 5, 6, 7, null, 10])
  })
})
