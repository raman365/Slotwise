import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { z } from 'zod'
import { addMinutes, isBefore, startOfDay } from 'date-fns'
import { Clock3, ExternalLink, Globe, UserRound, X } from 'lucide-react'
import type { Appointment, AppointmentStatus } from '../../types'
import { useData, useDb, useLookups, useTerms } from '../../state/DataContext'
import { useToast } from '../../state/Toasts'
import { useBookingCheck } from '../../hooks/useBookingCheck'
import { getAvailableSlots } from '../../lib/scheduling'
import { atTime, fmt, toDate } from '../../lib/dates'
import { isOpen, NEXT_STATUSES, STATUS_META } from '../../lib/status'
import { cn } from '../../lib/cn'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { Select } from '../ui/Select'
import { StatusPill } from '../ui/StatusPill'
import { ServiceIcon } from '../ui/ServiceIcon'
import { DatePicker } from './DatePicker'

const formSchema = z.object({
  serviceId: z.string().min(1, 'Choose a service'),
  staffId: z.string().min(1, 'Choose a staff member'),
  date: z.date(),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Choose a time'),
  status: z.string(),
  notes: z.string().max(500, 'Keep notes under 500 characters'),
})

type FormErrors = Partial<Record<keyof z.infer<typeof formSchema>, string>>

function Field({ label, htmlFor, error, children }: { label: string; htmlFor: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="label">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${htmlFor}-error`} className="mt-1 text-xs text-bad">
          {error}
        </p>
      )}
    </div>
  )
}

interface EditAppointmentPanelProps {
  appointment: Appointment
  onClose: () => void
  /** Show the panel's own title bar (the docked panel does; the mobile sheet has one already). */
  showHeader?: boolean
}

export function EditAppointmentPanel({ appointment: a, onClose, showHeader = true }: EditAppointmentPanelProps) {
  const db = useDb()
  const terms = useTerms()
  const { mutate } = useData()
  const toast = useToast()
  const check = useBookingCheck()
  const { patientById, serviceById, staffById } = useLookups()
  const uid = useId()
  const firstField = useRef<HTMLSelectElement>(null)

  const editable = isOpen(a.status)
  const [serviceId, setServiceId] = useState(a.serviceId)
  const [staffId, setStaffId] = useState(a.staffId)
  const [date, setDate] = useState(() => startOfDay(toDate(a.start)))
  const [time, setTime] = useState(() => fmt.time(a.start))
  const [status, setStatus] = useState<AppointmentStatus>(a.status)
  const [notes, setNotes] = useState(a.notes)
  const [errors, setErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)

  // Start fresh whenever a different appointment is opened.
  useEffect(() => {
    setServiceId(a.serviceId)
    setStaffId(a.staffId)
    setDate(startOfDay(toDate(a.start)))
    setTime(fmt.time(a.start))
    setStatus(a.status)
    setNotes(a.notes)
    setErrors({})
    firstField.current?.focus()
  }, [a.id])

  const patient = patientById.get(a.patientId)
  const service = serviceById.get(serviceId)
  const staff = staffById.get(staffId)
  const patientName = patient ? `${patient.firstName} ${patient.lastName}` : `Unknown ${terms.personLower}`

  const eligibleStaff = useMemo(
    () => db.staff.filter((s) => s.serviceIds.includes(serviceId) && (s.active || s.id === a.staffId)),
    [db.staff, serviceId, a.staffId],
  )

  // Times offered: free slots for this staff, service and day, plus the current time when nothing changed.
  const timeOptions = useMemo(() => {
    if (!service || !staff) return []
    const slots = editable
      ? getAvailableSlots(staff, service, date, {
          appointments: db.appointments,
          services: db.services,
          slotIntervalMin: db.settings.slotIntervalMin,
          openingHours: db.settings.openingHours,
          excludeAppointmentId: a.id,
        }).map((s) => fmt.time(s.start))
      : []
    const original = fmt.time(a.start)
    const unchanged = staffId === a.staffId && serviceId === a.serviceId && fmt.iso(date) === fmt.iso(a.start)
    if (unchanged && !slots.includes(original)) slots.push(original)
    return slots.sort()
  }, [service, staff, editable, date, db, a, staffId, serviceId])

  // Keep the selected staff and time valid as other fields change.
  useEffect(() => {
    if (!eligibleStaff.some((s) => s.id === staffId) && eligibleStaff[0]) setStaffId(eligibleStaff[0].id)
  }, [eligibleStaff, staffId])
  useEffect(() => {
    if (timeOptions.length && !timeOptions.includes(time)) setTime(timeOptions[0] as string)
  }, [timeOptions, time])

  const statusOptions: AppointmentStatus[] = [a.status, ...NEXT_STATUSES[a.status]]
  const end = service ? addMinutes(atTime(date, time), service.durationMin) : null

  const save = async () => {
    const parsed = formSchema.safeParse({ serviceId, staffId, date, time: timeOptions.includes(time) ? time : '', status, notes })
    if (!parsed.success) {
      const next: FormErrors = {}
      for (const issue of parsed.error.issues) next[issue.path[0] as keyof FormErrors] ??= issue.message
      setErrors(next)
      return
    }
    setErrors({})
    if (!service || !end) return
    const start = atTime(date, time)
    const scheduleChanged =
      start.toISOString() !== new Date(a.start).toISOString() || staffId !== a.staffId || serviceId !== a.serviceId

    if (scheduleChanged) {
      const problem = check({ id: a.id, patientId: a.patientId, staffId, serviceId, start, end })
      if (problem) {
        toast.error('Those changes clash with the diary', problem)
        return
      }
    }

    setSaving(true)
    try {
      await mutate((r) =>
        r.updateAppointment(a.id, {
          serviceId,
          staffId,
          start: start.toISOString(),
          end: end.toISOString(),
          status,
          notes: notes.trim(),
        }),
      )
      const title =
        status !== a.status ? `Appointment ${STATUS_META[status].label.toLowerCase()}` : 'Changes saved'
      toast.success(title, `${patientName}, ${fmt.dayTime(start)} with ${staff?.name}.`)
      onClose()
    } catch (e) {
      toast.error('Could not save the appointment', e instanceof Error ? e.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  const id = (name: string) => `${uid}-${name}`

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
      className="flex h-full flex-col"
      aria-label="Edit appointment"
      noValidate
    >
      {showHeader && (
        <div className="flex items-center justify-between gap-3 px-4 pt-4">
          <h2 className="text-[15px] font-semibold">Edit Appointment</h2>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1 rounded-lg p-1.5 text-muted hover:bg-panel-3 hover:text-ink"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      <div className="flex-1 space-y-3.5 overflow-y-auto px-4 pt-3 pb-4">
        <div className="flex items-center gap-3 rounded-xl border border-line-soft bg-night-2/60 p-2.5">
          <Avatar name={patientName} seed={a.patientId} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-ink">{patientName}</p>
            <p className="flex items-center gap-2 text-xs text-muted">
              #{patient?.code}
              {a.source === 'online' && (
                <span className="inline-flex items-center gap-1 rounded-md bg-st-pending/12 px-1.5 py-px text-[11px] font-medium text-st-pending">
                  <Globe className="size-3" aria-hidden />
                  Booked online
                </span>
              )}
            </p>
          </div>
          {patient && (
            <Link
              to={`/patients/${patient.id}`}
              className="rounded-md p-1.5 text-muted hover:bg-panel-3 hover:text-ink"
              aria-label={`Open ${patientName}'s record`}
              title="Open record"
            >
              <ExternalLink className="size-4" />
            </Link>
          )}
        </div>

        {!editable && (
          <p className="rounded-lg border border-line-soft bg-panel-2 px-3 py-2 text-xs text-muted">
            This appointment is marked {STATUS_META[a.status].label}, so its time and staff can no longer be changed.
          </p>
        )}

        <Field label="Service" htmlFor={id('service')} error={errors.serviceId}>
          <Select
            ref={firstField}
            id={id('service')}
            value={serviceId}
            disabled={!editable}
            onChange={(e) => setServiceId(e.target.value)}
            icon={service ? <ServiceIcon icon={service.icon} className="text-brand-soft" /> : undefined}
            className="w-full"
          >
            {db.services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.durationMin} min)
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Date" htmlFor={id('date')}>
          <DatePicker
            id={id('date')}
            value={date}
            disabled={!editable}
            onChange={setDate}
            isDisabled={(d) => isBefore(d, startOfDay(new Date()))}
          />
        </Field>

        <Field label="Time" htmlFor={id('time')} error={errors.time}>
          {timeOptions.length > 0 ? (
            <Select
              id={id('time')}
              value={time}
              disabled={!editable}
              onChange={(e) => setTime(e.target.value)}
              icon={<Clock3 />}
              className="w-full"
              aria-describedby={errors.time ? `${id('time')}-error` : undefined}
            >
              {timeOptions.map((t) => {
                const s = atTime(date, t)
                return (
                  <option key={t} value={t}>
                    {fmt.timeRange(s, addMinutes(s, service?.durationMin ?? 0))}
                  </option>
                )
              })}
            </Select>
          ) : (
            <p id={id('time')} className="rounded-lg border border-dashed border-line px-3 py-2 text-xs text-muted">
              {staff?.name ?? 'This staff member'} has no free {service?.name ?? ''} times on {fmt.dayShort(date)}. Try
              another day or staff member.
            </p>
          )}
        </Field>

        <Field label="Staff" htmlFor={id('staff')} error={errors.staffId}>
          <Select
            id={id('staff')}
            value={staffId}
            disabled={!editable}
            onChange={(e) => setStaffId(e.target.value)}
            icon={<UserRound />}
            className="w-full"
          >
            {eligibleStaff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Status" htmlFor={id('status')}>
          <div className="flex items-center gap-2">
            <Select
              id={id('status')}
              value={status}
              disabled={statusOptions.length === 1}
              onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
              className="min-w-0 flex-1"
            >
              {statusOptions.map((s) => (
                <option key={s} value={s}>
                  {STATUS_META[s].label}
                </option>
              ))}
            </Select>
            <StatusPill status={status} />
          </div>
        </Field>

        <Field label="Notes" htmlFor={id('notes')} error={errors.notes}>
          <textarea
            id={id('notes')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes..."
            rows={3}
            className={cn('field h-auto resize-none py-2 leading-snug')}
            aria-invalid={errors.notes ? true : undefined}
          />
        </Field>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-line-soft px-4 py-3">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={saving || (editable && timeOptions.length === 0)}>
          {saving ? 'Saving...' : 'Save Changes'}
        </Button>
      </div>
    </form>
  )
}
