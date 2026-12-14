import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarSearch,
  Clock3,
  MailCheck,
  RotateCcw,
  Search,
  Sparkles,
  Stethoscope,
  UserRound,
  UsersRound,
} from 'lucide-react'
import type { Appointment, AppointmentStatus, ID, Patient, Service, Staff } from '../../types'
import { useData, useDb, useLookups, useTerms } from '../../state/DataContext'
import { useToast } from '../../state/Toasts'
import { useNow } from '../../hooks/useNow'
import { useBookingCheck } from '../../hooks/useBookingCheck'
import { fmt } from '../../lib/dates'
import { getAvailableSlotsForAny, type SlotContext } from '../../lib/scheduling'
import {
  availableDays,
  BOOKING_HORIZON_DAYS,
  dayPart,
  eligibleStaff,
  findMatchingPatient,
  firstAvailable,
  groupSlotsByTime,
  pickStaffForSlot,
  type DayPart,
  type TimeOption,
} from '../../lib/booking'
import { cn } from '../../lib/cn'
import { Stepper } from './Stepper'
import { MiniCalendar } from '../calendar/MiniCalendar'
import { Button, ButtonLink } from '../ui/Button'
import { Avatar } from '../ui/Avatar'
import { ServiceIcon } from '../ui/ServiceIcon'
import { EmptyState } from '../ui/EmptyState'
import { Segmented } from '../ui/Segmented'
import { Select } from '../ui/Select'
import { Field, fieldAria, Input, Textarea } from '../ui/Field'
import { StatusPill } from '../ui/StatusPill'
import { validatePatientForm, type PatientFormErrors, type PatientFormValues } from '../patients/patientForm'

export interface WizardPrefill {
  serviceId?: ID
  staffId?: ID
  date?: Date
  /** HH:mm */
  time?: string
  patientId?: ID
}

interface BookingWizardProps {
  mode: 'admin' | 'public'
  prefill?: WizardPrefill
}

const STEPS = ['Service', 'Doctor', 'Date & Time', 'Confirm']
const NEXT_LABELS = ['Next: Choose Doctor', 'Next: Pick a Time', 'Next: Confirm']
const ANY = 'any'

const ICON_TINT: Record<string, string> = {
  mint: 'bg-tile-mint/15 text-tile-mint',
  lavender: 'bg-tile-lavender/15 text-tile-lavender',
  lemon: 'bg-tile-lemon/15 text-tile-lemon',
  sky: 'bg-tile-sky/15 text-tile-sky',
  peach: 'bg-tile-peach/15 text-tile-peach',
  rose: 'bg-tile-rose/15 text-tile-rose',
}

const EMPTY_PERSON: PatientFormValues = {
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  phone: '',
  email: '',
  address: '',
  medicalNotes: '',
}

/** Radio input styled as a card: native radios give arrow-key movement for free. */
function RadioCard({
  name,
  checked,
  disabled,
  onChange,
  className,
  children,
}: {
  name: string
  checked: boolean
  disabled?: boolean
  onChange: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <label
      className={cn(
        'relative flex cursor-pointer rounded-xl border p-3.5 transition-[border-color,background-color,box-shadow]',
        'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-soft',
        checked
          ? 'border-brand-soft/80 bg-brand/18 shadow-[0_0_0_1px_rgb(123_77_255/0.35),0_12px_30px_-14px_rgb(123_77_255/0.9)]'
          : 'border-line bg-panel-2/60 hover:border-line-strong hover:bg-panel-2',
        disabled && 'cursor-not-allowed opacity-50 hover:border-line hover:bg-panel-2/60',
        className,
      )}
    >
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onChange} className="sr-only" />
      {children}
    </label>
  )
}

export function BookingWizard({ mode, prefill }: BookingWizardProps) {
  const db = useDb()
  const lookups = useLookups()
  const terms = useTerms()
  const toast = useToast()
  const { mutate } = useData()
  const check = useBookingCheck()
  const now = useNow()
  const isAdmin = mode === 'admin'

  const services = useMemo(() => db.services.filter((s) => eligibleStaff(db.staff, s.id).length > 0), [db.services, db.staff])
  const validService = prefill?.serviceId && services.some((s) => s.id === prefill.serviceId) ? prefill.serviceId : null
  const validStaff =
    validService && prefill?.staffId && eligibleStaff(db.staff, validService).some((s) => s.id === prefill.staffId)
      ? prefill.staffId
      : null

  const [step, setStep] = useState(validService ? (validStaff ? 2 : 1) : 0)
  const [serviceId, setServiceId] = useState<ID | null>(validService)
  const [staffChoice, setStaffChoice] = useState<ID | null>(validStaff)
  const [date, setDate] = useState<Date | null>(prefill?.date ?? null)
  const [time, setTime] = useState<string | null>(null)
  const [booked, setBooked] = useState<{ appointment: Appointment; patient: Patient; matched: boolean } | null>(null)

  const service = serviceId ? lookups.serviceById.get(serviceId) : undefined
  const eligible = useMemo(() => (serviceId ? eligibleStaff(db.staff, serviceId) : []), [db.staff, serviceId])
  const candidates = useMemo(
    () => (staffChoice === ANY ? eligible : eligible.filter((s) => s.id === staffChoice)),
    [eligible, staffChoice],
  )

  const minuteKey = Math.floor(now.getTime() / 60_000)
  const ctx = useMemo<SlotContext>(
    () => ({
      appointments: db.appointments,
      services: db.services,
      slotIntervalMin: db.settings.slotIntervalMin,
      openingHours: db.settings.openingHours,
      now,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.appointments, db.services, db.settings, minuteKey],
  )

  const days = useMemo(
    () => (service && candidates.length ? availableDays(candidates, service, now, BOOKING_HORIZON_DAYS, ctx) : new Set<string>()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [service, candidates, ctx],
  )

  // Land on a bookable day: the requested one if it has room, otherwise the first free day.
  useEffect(() => {
    if (step !== 2 || days.size === 0) return
    if (date && days.has(fmt.iso(date))) return
    const first = [...days].sort()[0]
    if (first) {
      setDate(new Date(`${first}T00:00:00`))
      setTime(null)
    }
  }, [step, days, date])

  const options = useMemo(
    () => (service && date ? groupSlotsByTime(getAvailableSlotsForAny(candidates, service, date, ctx)) : []),
    [service, candidates, date, ctx],
  )
  // A time passed in (from a click on the calendar) is picked once it is actually free.
  const preferredTime = useRef(prefill?.time ?? null)
  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    const wanted = preferredTime.current
    if (step !== 2 || !wanted || time || !date || (prefill?.date && fmt.iso(date) !== fmt.iso(prefill.date))) return
    preferredTime.current = null
    if (options.some((o) => o.time === wanted)) {
      setTime(wanted)
      return
    }
    // Say why the time that was clicked is not offered, and what is closest.
    const target = Number(wanted.slice(0, 2)) * 60 + Number(wanted.slice(3))
    const nearest = [...options].sort(
      (a, b) =>
        Math.abs(a.start.getHours() * 60 + a.start.getMinutes() - target) -
        Math.abs(b.start.getHours() * 60 + b.start.getMinutes() - target),
    )[0]
    setNotice(
      `${wanted} is not free for ${service?.name ?? 'this service'}, allowing for its length and the time needed between appointments.` +
        (nearest ? ` The nearest free time is ${nearest.time}.` : ''),
    )
  }, [step, options, time, date, prefill?.date, service?.name])

  const option = options.find((o) => o.time === time)
  const resolvedStaffId =
    option && date ? (staffChoice === ANY ? pickStaffForSlot(option.staffIds, db.appointments, date) : staffChoice) : null
  const resolvedStaff = resolvedStaffId ? lookups.staffById.get(resolvedStaffId) : undefined

  // Move focus to the step heading so screen readers announce the new step.
  const heading = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    heading.current?.focus()
  }, [step, booked])

  const canNext = [!!service, !!staffChoice, !!option][step] ?? false
  const go = (to: number) => setStep(Math.max(0, Math.min(3, to)))

  const reset = () => {
    setBooked(null)
    setServiceId(null)
    setStaffChoice(null)
    setDate(null)
    setTime(null)
    setStep(0)
  }

  if (booked) {
    return <BookedView mode={mode} booked={booked} onAgain={reset} headingRef={heading} />
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_300px]">
      <section className="panel min-w-0" aria-labelledby="wizard-step-title">
        <Stepper steps={STEPS} current={step} onSelect={go} className="border-b border-line-soft px-3 pt-5 pb-4 sm:px-8" />

        <div className="px-4 py-5 sm:px-6">
          {step === 0 && (
            <StepIntro headingRef={heading} title="1. Select a Service" subtitle="Choose the appointment type you need." />
          )}
          {step === 1 && (
            <StepIntro
              headingRef={heading}
              title={`2. Choose a Doctor`}
              subtitle={`Pick who you would like to see for ${service?.name}, or take the first free time.`}
            />
          )}
          {step === 2 && (
            <StepIntro
              headingRef={heading}
              title="3. Pick a Date & Time"
              subtitle="Only times that are genuinely free are shown, including time between appointments."
            />
          )}
          {step === 3 && (
            <StepIntro
              headingRef={heading}
              title="4. Confirm"
              subtitle={isAdmin ? `Choose the ${terms.personLower} and check the details.` : 'Tell us who the appointment is for.'}
            />
          )}

          <div className="mt-4">
            {step === 0 && (
              <ServiceStep
                services={services}
                value={serviceId}
                showDescription={!isAdmin}
                onChange={(id) => {
                  setServiceId(id)
                  const offered = eligibleStaff(db.staff, id)
                  const preferred = prefill?.staffId
                  if (preferred && staffChoice === null && offered.some((s) => s.id === preferred)) setStaffChoice(preferred)
                  else if (!(staffChoice === ANY || offered.some((s) => s.id === staffChoice))) setStaffChoice(null)
                  setTime(null)
                }}
              />
            )}
            {step === 1 && service && (
              <StaffStep
                service={service}
                staff={eligible}
                value={staffChoice}
                ctx={ctx}
                now={now}
                onChange={(id) => {
                  setStaffChoice(id)
                  setTime(null)
                }}
              />
            )}
            {step === 2 && service && (
              <DateTimeStep
                days={days}
                date={date}
                options={options}
                time={time}
                anyStaff={staffChoice === ANY}
                resolvedStaff={resolvedStaff}
                notice={notice}
                onDate={(d) => {
                  setDate(d)
                  setTime(null)
                  setNotice(null)
                }}
                onTime={(t) => {
                  setTime(t)
                  setNotice(null)
                }}
                onBack={() => go(1)}
              />
            )}
            {step === 3 && service && option && resolvedStaff && date && (
              <ConfirmStep
                mode={mode}
                service={service}
                staff={resolvedStaff}
                option={option}
                initialPatientId={prefill?.patientId}
                onBooked={setBooked}
                onSlotGone={() => {
                  setTime(null)
                  go(2)
                }}
                check={check}
                mutate={mutate}
                toast={toast}
                patients={db.patients}
              />
            )}
          </div>
        </div>

        {step < 3 && (
          <div className="sticky bottom-0 z-10 flex items-center justify-between gap-3 rounded-b-[inherit] border-t border-line-soft bg-panel/95 px-4 py-3 backdrop-blur sm:px-6 lg:static lg:bg-transparent lg:backdrop-blur-none">
            {step > 0 ? (
              <Button variant="ghost" icon={<ArrowLeft />} onClick={() => go(step - 1)}>
                Back
              </Button>
            ) : (
              <span />
            )}
            <Button variant="primary" onClick={() => go(step + 1)} disabled={!canNext}>
              {NEXT_LABELS[step]}
              <ArrowRight />
            </Button>
          </div>
        )}
      </section>

      <Summary
        service={service}
        staffLabel={
          staffChoice === ANY
            ? resolvedStaff
              ? `${resolvedStaff.name} (first available)`
              : 'Any available'
            : staffChoice
              ? lookups.staffById.get(staffChoice)?.name
              : undefined
        }
        date={date && step >= 2 ? date : null}
        option={option}
        step={step}
        onEdit={go}
      />
    </div>
  )
}

function StepIntro({ title, subtitle, headingRef }: { title: string; subtitle: string; headingRef: React.RefObject<HTMLHeadingElement | null> }) {
  return (
    <div>
      <h2 id="wizard-step-title" ref={headingRef} tabIndex={-1} className="text-base font-semibold focus:outline-none">
        {title}
      </h2>
      <p className="mt-0.5 text-xs text-muted">{subtitle}</p>
    </div>
  )
}

/* ------------------------------------------------------------- step 1 */

function ServiceStep({
  services,
  value,
  showDescription,
  onChange,
}: {
  services: Service[]
  value: ID | null
  showDescription: boolean
  onChange: (id: ID) => void
}) {
  if (services.length === 0) {
    return (
      <EmptyState
        icon={<Stethoscope />}
        title="No services can be booked"
        description="Every service needs at least one active staff member who offers it."
      />
    )
  }
  return (
    <fieldset>
      <legend className="sr-only">Service</legend>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-3">
        {services.map((s) => (
          <RadioCard key={s.id} name="service" checked={value === s.id} onChange={() => onChange(s.id)} className="flex-col gap-3">
            <span className={cn('flex size-10 items-center justify-center rounded-xl', ICON_TINT[s.color])}>
              <ServiceIcon icon={s.icon} className="size-5" />
            </span>
            <span>
              <span className="block font-semibold text-ink">{s.name}</span>
              <span className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                <Clock3 className="size-3.5" aria-hidden />
                {s.durationMin} minutes
              </span>
              {showDescription && s.description && <span className="mt-1.5 block text-xs text-body">{s.description}</span>}
            </span>
          </RadioCard>
        ))}
      </div>
    </fieldset>
  )
}

/* ------------------------------------------------------------- step 2 */

function StaffStep({
  service,
  staff,
  value,
  ctx,
  now,
  onChange,
}: {
  service: Service
  staff: Staff[]
  value: ID | null
  ctx: SlotContext
  now: Date
  onChange: (id: ID) => void
}) {
  const next = useMemo(() => {
    const map = new Map<ID, Date | null>()
    for (const s of staff) map.set(s.id, firstAvailable([s], service, now, BOOKING_HORIZON_DAYS, ctx)?.start ?? null)
    return map
  }, [staff, service, now, ctx])
  const soonest = [...next.values()].filter((d): d is Date => !!d).sort((a, b) => a.getTime() - b.getTime())[0]
  const nextLabel = (d: Date | null | undefined) =>
    d ? `Next free: ${fmt.dayTime(d)}` : `No free times in the next ${BOOKING_HORIZON_DAYS} days`

  return (
    <fieldset>
      <legend className="sr-only">Doctor</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <RadioCard name="staff" checked={value === ANY} disabled={!soonest} onChange={() => onChange(ANY)} className="items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-electric text-white">
            <Sparkles className="size-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-ink">Any available</span>
            <span className="block text-xs text-muted">
              {staff.length} {staff.length === 1 ? 'person offers' : 'people offer'} this
            </span>
            <span className="mt-0.5 block text-xs text-brand-soft">{nextLabel(soonest)}</span>
          </span>
        </RadioCard>
        {staff.map((s) => {
          const d = next.get(s.id)
          return (
            <RadioCard key={s.id} name="staff" checked={value === s.id} disabled={!d} onChange={() => onChange(s.id)} className="items-center gap-3">
              <Avatar name={s.name} seed={s.id} size="md" active={value === s.id} />
              <span className="min-w-0">
                <span className="block truncate font-semibold text-ink">{s.name}</span>
                <span className="block truncate text-xs text-muted">{s.role}</span>
                <span className={cn('mt-0.5 block text-xs', d ? 'text-body' : 'text-faint')}>{nextLabel(d)}</span>
              </span>
            </RadioCard>
          )
        })}
      </div>
    </fieldset>
  )
}

/* ------------------------------------------------------------- step 3 */

function DateTimeStep({
  days,
  date,
  options,
  time,
  anyStaff,
  resolvedStaff,
  notice,
  onDate,
  onTime,
  onBack,
}: {
  notice: string | null
  days: Set<string>
  date: Date | null
  options: TimeOption[]
  time: string | null
  anyStaff: boolean
  resolvedStaff?: Staff
  onDate: (d: Date) => void
  onTime: (t: string) => void
  onBack: () => void
}) {
  if (days.size === 0) {
    return (
      <EmptyState
        icon={<CalendarSearch />}
        title={`No free times in the next ${BOOKING_HORIZON_DAYS} days`}
        description="Try another doctor, or choose Any available."
        action={
          <Button icon={<ArrowLeft />} onClick={onBack}>
            Choose another doctor
          </Button>
        }
      />
    )
  }
  const groups = new Map<DayPart, TimeOption[]>()
  options.forEach((o) => groups.set(dayPart(o.time), [...(groups.get(dayPart(o.time)) ?? []), o]))

  return (
    <div className="grid gap-5 md:grid-cols-[260px_1fr]">
      <div className="subpanel self-start p-3">
        <MiniCalendar
          value={date ?? new Date()}
          onChange={onDate}
          marked={days}
          isDisabled={(d) => !days.has(fmt.iso(d))}
        />
        <p className="mt-2 flex items-center gap-1.5 px-1 text-[11px] text-faint">
          <span className="size-1.5 rounded-full bg-brand-soft" aria-hidden /> Days with free times
        </p>
      </div>
      <div className="min-w-0">
        <p className="font-semibold text-ink">{date ? fmt.dayFull(date) : 'Choose a day'}</p>
        <p className="text-xs text-muted" aria-live="polite">
          {options.length === 0 ? 'No free times on this day.' : `${options.length} free ${options.length === 1 ? 'time' : 'times'}`}
        </p>
        {notice && (
          <p role="status" className="mt-3 rounded-lg border border-st-pending/50 bg-st-pending/10 px-3 py-2 text-xs text-body">
            {notice}
          </p>
        )}
        <div className="mt-3 space-y-4">
          {[...groups].map(([part, list]) => (
            <fieldset key={part}>
              <legend className="mb-2 text-[11px] font-semibold tracking-wide text-faint uppercase">{part}</legend>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-2">
                {list.map((o) => {
                  const checked = time === o.time
                  return (
                    <label
                      key={o.time}
                      className={cn(
                        'flex h-9 cursor-pointer items-center justify-center rounded-lg border text-[13px] font-semibold transition-colors',
                        'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-soft',
                        checked
                          ? 'border-brand-soft bg-brand text-white shadow-[var(--shadow-brand)]'
                          : 'border-line bg-panel-2/60 text-body hover:border-brand/70 hover:text-ink',
                      )}
                    >
                      <input type="radio" name="time" className="sr-only" checked={checked} onChange={() => onTime(o.time)} />
                      {o.time}
                    </label>
                  )
                })}
              </div>
            </fieldset>
          ))}
        </div>
        {time && resolvedStaff && (
          <p className="mt-4 flex items-center gap-2 rounded-lg border border-line-soft bg-panel-2/60 px-3 py-2 text-xs text-body">
            <UserRound className="size-4 text-brand-soft" aria-hidden />
            {anyStaff ? 'First available: ' : 'With '}
            <strong className="text-ink">{resolvedStaff.name}</strong>
          </p>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------- step 4 */

type Toast = ReturnType<typeof useToast>
type Mutate = ReturnType<typeof useData>['mutate']
type Check = ReturnType<typeof useBookingCheck>

function ConfirmStep({
  mode,
  service,
  staff,
  option,
  initialPatientId,
  patients,
  onBooked,
  onSlotGone,
  check,
  mutate,
  toast,
}: {
  mode: 'admin' | 'public'
  service: Service
  staff: Staff
  option: TimeOption
  initialPatientId?: ID
  patients: Patient[]
  onBooked: (b: { appointment: Appointment; patient: Patient; matched: boolean }) => void
  onSlotGone: () => void
  check: Check
  mutate: Mutate
  toast: Toast
}) {
  const terms = useTerms()
  const isAdmin = mode === 'admin'
  const validInitial = initialPatientId && patients.some((p) => p.id === initialPatientId) ? initialPatientId : null
  const [who, setWho] = useState<'existing' | 'new'>(isAdmin ? 'existing' : 'new')
  const [patientId, setPatientId] = useState<ID | null>(validInitial)
  const [pickError, setPickError] = useState('')
  const [person, setPerson] = useState<PatientFormValues>(EMPTY_PERSON)
  const [errors, setErrors] = useState<PatientFormErrors>({})
  const [status, setStatus] = useState<AppointmentStatus>('confirmed')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const setField = (key: keyof PatientFormValues) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setPerson((v) => ({ ...v, [key]: e.target.value }))
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    let existing: Patient | undefined
    let fresh: Omit<Patient, 'id' | 'code' | 'createdAt' | 'notes' | 'files'> | undefined

    if (who === 'existing') {
      existing = patients.find((p) => p.id === patientId)
      if (!existing) {
        setPickError(`Choose a ${terms.personLower} from the list`)
        document.getElementById('patient-picker')?.focus()
        return
      }
    } else {
      const result = validatePatientForm(person)
      const extra: PatientFormErrors = {}
      if (!isAdmin && !person.email.trim()) extra.email = 'Enter your email so we can confirm the booking'
      if (!result.ok || extra.email) {
        const all = { ...(result.ok ? {} : result.errors), ...extra }
        setErrors(all)
        const first = Object.keys(all)[0]
        if (first) document.getElementById(`bk-${first}`)?.focus()
        return
      }
      fresh = result.data
      existing = findMatchingPatient(patients, fresh)
    }

    const problem = check({
      patientId: existing?.id ?? '__new__',
      staffId: staff.id,
      serviceId: service.id,
      start: option.start,
      end: option.end,
    })
    if (problem) {
      toast.error('That time is no longer free', problem)
      onSlotGone()
      return
    }

    setSaving(true)
    try {
      const result = await mutate(async (r) => {
        const patient = existing ?? (await r.createPatient(fresh!))
        const appointment = await r.createAppointment({
          patientId: patient.id,
          staffId: staff.id,
          serviceId: service.id,
          start: option.start.toISOString(),
          end: option.end.toISOString(),
          status: isAdmin ? status : 'pending',
          notes: notes.trim(),
          source: isAdmin ? 'admin' : 'online',
        })
        return { appointment, patient }
      })
      onBooked({ ...result, matched: who === 'new' && !!existing })
      toast.success(isAdmin ? 'Appointment booked' : 'Request sent', `${fmt.dayTime(option.start)} with ${staff.name}`)
    } catch (err) {
      toast.error('Could not book', err instanceof Error ? err.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  const input = (key: keyof PatientFormValues, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Input {...fieldAria(`bk-${key}`, errors[key], key === 'dateOfBirth')} value={person[key]} onChange={setField(key)} {...extra} />
  )

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="subpanel grid gap-3 p-4 sm:grid-cols-2">
        <SummaryLine icon={<ServiceIcon icon={service.icon} />} label="Service">
          {service.name}, {service.durationMin} minutes
        </SummaryLine>
        <SummaryLine icon={<UserRound />} label="With">
          {staff.name}
          <span className="block text-xs text-muted">{staff.role}</span>
        </SummaryLine>
        <SummaryLine icon={<CalendarDays />} label="Date">
          {fmt.dayFull(option.start)}
        </SummaryLine>
        <SummaryLine icon={<Clock3 />} label="Time">
          {fmt.timeRange(option.start, option.end)}
        </SummaryLine>
      </div>

      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-ink">{isAdmin ? terms.person : 'Your details'}</h3>
          {isAdmin && (
            <Segmented
              label={`Existing or new ${terms.personLower}`}
              value={who}
              onChange={setWho}
              size="sm"
              options={[
                { value: 'existing', label: `Existing ${terms.personLower}` },
                { value: 'new', label: `New ${terms.personLower}` },
              ]}
            />
          )}
        </div>

        {who === 'existing' ? (
          <PatientPicker
            patients={patients}
            value={patientId}
            error={pickError}
            onChange={(id) => {
              setPatientId(id)
              setPickError('')
            }}
          />
        ) : (
          <div className="grid gap-x-3 gap-y-3.5 sm:grid-cols-2">
            <Field label="First name" htmlFor="bk-firstName" error={errors.firstName}>
              {input('firstName', { autoComplete: 'given-name' })}
            </Field>
            <Field label="Last name" htmlFor="bk-lastName" error={errors.lastName}>
              {input('lastName', { autoComplete: 'family-name' })}
            </Field>
            <Field label="Date of birth" htmlFor="bk-dateOfBirth" error={errors.dateOfBirth} hint="dd/mm/yyyy">
              {input('dateOfBirth', { inputMode: 'numeric', placeholder: 'dd/mm/yyyy', autoComplete: 'bday' })}
            </Field>
            <Field label="Phone" htmlFor="bk-phone" error={errors.phone}>
              {input('phone', { type: 'tel', autoComplete: 'tel', placeholder: '07700 900000' })}
            </Field>
            <Field label="Email" htmlFor="bk-email" error={errors.email} optional={isAdmin} className="sm:col-span-2">
              {input('email', { type: 'email', autoComplete: 'email', placeholder: 'name@example.com' })}
            </Field>
          </div>
        )}
      </div>

      <div className={cn('grid gap-3', isAdmin && 'sm:grid-cols-[200px_1fr]')}>
        {isAdmin && (
          <Field label="Status" htmlFor="bk-status" hint="Confirmed if they have agreed the time.">
            <Select id="bk-status" value={status} onChange={(e) => setStatus(e.target.value as AppointmentStatus)} className="w-full">
              <option value="confirmed">Confirmed</option>
              <option value="scheduled">Scheduled</option>
            </Select>
          </Field>
        )}
        <Field label={isAdmin ? 'Notes' : 'Anything we should know?'} htmlFor="bk-notes" optional>
          <Textarea
            id="bk-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isAdmin ? 'Optional notes...' : 'For example, the reason for your visit'}
            maxLength={500}
          />
        </Field>
      </div>

      {!isAdmin && (
        <p className="text-xs text-muted">
          Your request goes to the clinic, who will confirm it by email. Your details are only used for this appointment.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-4">
        <Button variant="ghost" icon={<ArrowLeft />} onClick={onSlotGone}>
          Change time
        </Button>
        <Button type="submit" variant="primary" icon={<CalendarCheck2 />} disabled={saving}>
          {saving ? 'Booking...' : isAdmin ? 'Confirm Booking' : 'Request Appointment'}
        </Button>
      </div>
    </form>
  )
}

function PatientPicker({
  patients,
  value,
  error,
  onChange,
}: {
  patients: Patient[]
  value: ID | null
  error: string
  onChange: (id: ID) => void
}) {
  const terms = useTerms()
  const [q, setQ] = useState('')
  const selected = patients.find((p) => p.id === value)
  const needle = q.trim().toLowerCase().replace(/^#/, '')
  const matches = useMemo(() => {
    const sorted = [...patients].sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName))
    if (!needle) return sorted.slice(0, 6)
    return sorted
      .filter((p) =>
        needle
          .split(/\s+/)
          .every((w) => `${p.firstName} ${p.lastName} ${p.code} ${p.email}`.toLowerCase().includes(w)),
      )
      .slice(0, 6)
  }, [patients, needle])

  return (
    <div>
      <label htmlFor="patient-picker" className="sr-only">
        Search {terms.peopleLower}
      </label>
      <div className="relative">
        <input
          id="patient-picker"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search ${terms.peopleLower} by name, ID or email...`}
          className="field pr-9"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'patient-picker-error' : undefined}
        />
        <Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
      </div>
      {error && (
        <p id="patient-picker-error" className="mt-1 text-xs text-bad">
          {error}
        </p>
      )}
      {selected && !matches.some((m) => m.id === selected.id) && (
        <p className="mt-2 text-xs text-muted">
          Selected: <strong className="text-ink">{`${selected.firstName} ${selected.lastName}`}</strong> #{selected.code}
        </p>
      )}
      {matches.length === 0 ? (
        <p className="mt-3 text-muted">Nobody matches. Switch to New {terms.personLower} to add them.</p>
      ) : (
        <fieldset className="mt-2">
          <legend className="sr-only">{terms.person}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {matches.map((p) => {
              const name = `${p.firstName} ${p.lastName}`
              return (
                <RadioCard key={p.id} name="patient" checked={value === p.id} onChange={() => onChange(p.id)} className="items-center gap-3 p-2.5">
                  <Avatar name={name} seed={p.id} active={value === p.id} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{name}</span>
                    <span className="block truncate text-xs text-faint">
                      #{p.code}, born {fmt.dateNumeric(`${p.dateOfBirth}T00:00:00`)}
                    </span>
                  </span>
                </RadioCard>
              )
            })}
          </div>
        </fieldset>
      )}
    </div>
  )
}

/* ------------------------------------------------------------- summary */

function SummaryLine({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line-soft bg-panel-2 text-brand-soft [&_svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-faint">{label}</p>
        <p className="text-ink">{children}</p>
      </div>
    </div>
  )
}

function Summary({
  service,
  staffLabel,
  date,
  option,
  step,
  onEdit,
}: {
  service?: Service
  staffLabel?: string
  date: Date | null
  option?: TimeOption
  step: number
  onEdit: (step: number) => void
}) {
  const rows: { label: string; value?: ReactNode; icon: ReactNode; step: number }[] = [
    {
      label: 'Service',
      icon: service ? <ServiceIcon icon={service.icon} /> : <Stethoscope />,
      value: service && `${service.name}, ${service.durationMin} min`,
      step: 0,
    },
    { label: 'Doctor', icon: <UsersRound />, value: staffLabel, step: 1 },
    { label: 'Date', icon: <CalendarDays />, value: date && fmt.dayWithYear(date), step: 2 },
    { label: 'Time', icon: <CalendarClock />, value: option && fmt.timeRange(option.start, option.end), step: 2 },
  ]
  return (
    <aside className="panel hidden p-5 lg:block" aria-label="Booking summary">
      <h2 className="text-[15px] font-semibold">Booking summary</h2>
      <ul className="mt-4 space-y-3.5">
        {rows.map((r) => (
          <li key={r.label} className="flex items-start gap-3">
            <span
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-lg border [&_svg]:size-4',
                r.value ? 'border-brand/50 bg-brand/15 text-brand-soft' : 'border-line-soft bg-panel-2 text-faint',
              )}
            >
              {r.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-faint">{r.label}</p>
              <p className={cn('truncate', r.value ? 'text-ink' : 'text-faint')}>{r.value || 'Not chosen yet'}</p>
            </div>
            {r.value && step > r.step && (
              <button type="button" onClick={() => onEdit(r.step)} className="text-xs font-semibold text-brand-soft hover:underline">
                Change<span className="sr-only"> {r.label.toLowerCase()}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </aside>
  )
}

/* ------------------------------------------------------------- done */

function BookedView({
  mode,
  booked,
  onAgain,
  headingRef,
}: {
  mode: 'admin' | 'public'
  booked: { appointment: Appointment; patient: Patient; matched: boolean }
  onAgain: () => void
  headingRef: React.RefObject<HTMLHeadingElement | null>
}) {
  const { serviceById, staffById } = useLookups()
  const terms = useTerms()
  const { appointment: a, patient: p, matched } = booked
  const isAdmin = mode === 'admin'
  return (
    <section className="panel mx-auto max-w-xl px-6 py-8 text-center" aria-labelledby="booked-title">
      <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-st-confirmed/15 text-good shadow-[0_0_30px_rgb(47_191_113/0.35)]">
        {isAdmin ? <CalendarCheck2 className="size-7" /> : <MailCheck className="size-7" />}
      </div>
      <h2 id="booked-title" ref={headingRef} tabIndex={-1} className="mt-4 text-xl font-bold focus:outline-none">
        {isAdmin ? 'Appointment booked' : 'Request sent'}
      </h2>
      <p className="mt-1 text-muted">
        {isAdmin
          ? `${p.firstName} ${p.lastName} is booked in.`
          : `Thank you, ${p.firstName}. The clinic will confirm by email${p.email ? ` to ${p.email}` : ''}.`}
      </p>
      <dl className="subpanel mt-5 grid gap-3 p-4 text-left sm:grid-cols-2">
        <div>
          <dt className="text-xs text-faint">Service</dt>
          <dd className="text-ink">{serviceById.get(a.serviceId)?.name}</dd>
        </div>
        <div>
          <dt className="text-xs text-faint">With</dt>
          <dd className="text-ink">{staffById.get(a.staffId)?.name}</dd>
        </div>
        <div>
          <dt className="text-xs text-faint">When</dt>
          <dd className="text-ink">
            {fmt.dayWithYear(a.start)}, {fmt.timeRange(a.start, a.end)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-faint">Status</dt>
          <dd>
            <StatusPill status={a.status} />
          </dd>
        </div>
      </dl>
      {matched && (
        <p className="mt-3 text-xs text-muted">
          Matched to the existing {terms.personLower} record #{p.code}.
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button icon={<RotateCcw />} onClick={onAgain}>
          Book another
        </Button>
        {isAdmin && (
          <>
            <ButtonLink to={`/patients/${p.id}`} icon={<UserRound />}>
              View record
            </ButtonLink>
            <ButtonLink to={`/calendar?date=${fmt.iso(a.start)}&appointment=${a.id}`} variant="primary" icon={<CalendarDays />}>
              View in calendar
            </ButtonLink>
          </>
        )}
      </div>
      {!isAdmin && (
        <p className="mt-6 text-xs text-faint">
          Need to change it? Call the clinic, or <Link to="/book" onClick={onAgain} className="text-brand-soft hover:underline">make another booking</Link>.
        </p>
      )}
    </section>
  )
}
