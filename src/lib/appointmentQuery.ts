/**
 * Search, filter and sort for the Appointment Management table. Pure so it is
 * unit tested and could become query parameters for an API later.
 */
import type { Appointment, AppointmentStatus, ID, Patient, Service, Staff } from '../types'

export type SortKey = 'date' | 'patient' | 'service' | 'staff' | 'status'
export type SortDir = 'asc' | 'desc'

export interface AppointmentQuery {
  q?: string
  staffId?: ID
  serviceId?: ID
  status?: AppointmentStatus
  /** Inclusive bounds on the start time. */
  from?: Date
  to?: Date
  sort?: SortKey
  dir?: SortDir
}

export interface QueryLookups {
  patientById: Map<ID, Patient>
  serviceById: Map<ID, Service>
  staffById: Map<ID, Staff>
}

const STATUS_ORDER: AppointmentStatus[] = ['in_progress', 'pending', 'scheduled', 'confirmed', 'completed', 'no_show', 'cancelled']

function patientName(p: Patient | undefined) {
  return p ? `${p.firstName} ${p.lastName}` : ''
}

/** Free-text match against patient name and number, service, staff and notes. */
export function matchesText(a: Appointment, q: string, l: QueryLookups): boolean {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  const p = l.patientById.get(a.patientId)
  const hay = [
    patientName(p),
    p?.code,
    p?.email,
    l.serviceById.get(a.serviceId)?.name,
    l.staffById.get(a.staffId)?.name,
    a.notes,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return needle.split(/\s+/).every((word) => hay.includes(word))
}

export function queryAppointments(appointments: Appointment[], query: AppointmentQuery, l: QueryLookups): Appointment[] {
  const from = query.from?.getTime() ?? -Infinity
  const to = query.to?.getTime() ?? Infinity
  const rows = appointments.filter((a) => {
    const t = Date.parse(a.start)
    if (t < from || t > to) return false
    if (query.staffId && a.staffId !== query.staffId) return false
    if (query.serviceId && a.serviceId !== query.serviceId) return false
    if (query.status && a.status !== query.status) return false
    return matchesText(a, query.q ?? '', l)
  })

  const dir = query.dir === 'desc' ? -1 : 1
  const key = query.sort ?? 'date'
  const value = (a: Appointment): string | number => {
    switch (key) {
      case 'patient': {
        const p = l.patientById.get(a.patientId)
        return p ? `${p.lastName} ${p.firstName}`.toLowerCase() : ''
      }
      case 'service':
        return l.serviceById.get(a.serviceId)?.name.toLowerCase() ?? ''
      case 'staff':
        return l.staffById.get(a.staffId)?.name.toLowerCase() ?? ''
      case 'status':
        return STATUS_ORDER.indexOf(a.status)
      default:
        return Date.parse(a.start)
    }
  }
  return rows.sort((a, b) => {
    const va = value(a)
    const vb = value(b)
    if (va < vb) return -1 * dir
    if (va > vb) return 1 * dir
    return a.start.localeCompare(b.start)
  })
}

export function paginate<T>(rows: T[], page: number, pageSize: number): { rows: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const safe = Math.min(Math.max(1, page), pages)
  return { rows: rows.slice((safe - 1) * pageSize, safe * pageSize), page: safe, pages }
}
