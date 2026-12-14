import { useCallback, useRef } from 'react'
import type { Appointment, ID } from '../types'
import { useDb, useLookups } from '../state/DataContext'
import { explainProblem, validateBooking, type Booking } from '../lib/scheduling'

export interface ProposedBooking {
  /** Existing appointment being changed; omit for a new booking. */
  id?: ID
  patientId: ID
  staffId: ID
  serviceId: ID
  start: Date
  end: Date
}

/**
 * Checks a proposed booking against every scheduling rule and returns a
 * plain-language reason when it is not allowed, or null when it is fine.
 * Always reads the latest data, so it is safe to call from Undo callbacks.
 */
export function useBookingCheck() {
  const db = useDb()
  const lookups = useLookups()
  const latest = useRef({ db, lookups })
  latest.current = { db, lookups }

  const describeAppointment = useCallback((a: Appointment | undefined) => {
    const { patientById, serviceById } = latest.current.lookups
    if (!a) return 'another appointment'
    const p = patientById.get(a.patientId)
    const s = serviceById.get(a.serviceId)
    return [p ? `${p.firstName} ${p.lastName}` : null, s?.name].filter(Boolean).join(', ')
  }, [])

  return useCallback(
    (proposal: ProposedBooking): string | null => {
      const { db: d, lookups: l } = latest.current
      const staff = l.staffById.get(proposal.staffId)
      const service = l.serviceById.get(proposal.serviceId)
      if (!staff || !service) return 'That staff member or service no longer exists.'
      const patient = l.patientById.get(proposal.patientId)
      const candidate: Booking & { serviceId: ID } = {
        id: proposal.id,
        staffId: proposal.staffId,
        patientId: proposal.patientId,
        serviceId: proposal.serviceId,
        start: proposal.start,
        end: proposal.end,
        bufferMin: service.bufferMin,
      }
      const problem = validateBooking(candidate, staff, {
        appointments: d.appointments,
        services: d.services,
        openingHours: d.settings.openingHours,
        now: new Date(),
        excludeAppointmentId: proposal.id,
      })
      if (!problem) return null
      const byId = new Map(d.appointments.map((a) => [a.id, a]))
      return explainProblem(problem, candidate, {
        staff: staff.name,
        service: service.name,
        person: patient ? `${patient.firstName} ${patient.lastName}` : undefined,
        describeBooking: (b) => describeAppointment(b.id ? byId.get(b.id) : undefined),
      })
    },
    [describeAppointment],
  )
}
