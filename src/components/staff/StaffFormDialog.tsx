import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { z } from 'zod'
import type { Staff, WeekHours } from '../../types'
import { useData, useDb } from '../../state/DataContext'
import { useToast } from '../../state/Toasts'
import { appointmentsOutsideHours, validateWeekHours, weeklyHours, type WeekHoursErrors } from '../../lib/staff'
import { weekHours } from '../../data/seed'
import { fmt } from '../../lib/dates'
import { Dialog } from '../ui/Dialog'
import { Button } from '../ui/Button'
import { Field, fieldAria, Input } from '../ui/Field'
import { Checkbox } from '../ui/Checkbox'
import { ServiceIcon } from '../ui/ServiceIcon'
import { WeekHoursEditor } from '../ui/WeekHoursEditor'

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(80),
  role: z.string().trim().min(1, 'Enter a role, for example Dentist').max(60),
  email: z.email('Enter a valid email address, like name@example.com'),
  phone: z.string().trim().max(30),
})

type Values = z.input<typeof schema>
type Errors = Partial<Record<keyof Values | 'serviceIds', string>>

const NEW_HOURS: WeekHours = weekHours({
  1: { start: '09:00', end: '17:00' },
  2: { start: '09:00', end: '17:00' },
  3: { start: '09:00', end: '17:00' },
  4: { start: '09:00', end: '17:00' },
  5: { start: '09:00', end: '17:00' },
})

interface StaffFormDialogProps {
  open: boolean
  staff: Staff | null
  onClose: () => void
}

export function StaffFormDialog({ open, staff, onClose }: StaffFormDialogProps) {
  const db = useDb()
  const { mutate } = useData()
  const toast = useToast()
  const first = useRef<HTMLInputElement>(null)
  const [values, setValues] = useState<Values>({ name: '', role: '', email: '', phone: '' })
  const [hours, setHours] = useState<WeekHours>(NEW_HOURS)
  const [serviceIds, setServiceIds] = useState<string[]>([])
  const [active, setActive] = useState(true)
  const [errors, setErrors] = useState<Errors>({})
  const [hourErrors, setHourErrors] = useState<WeekHoursErrors>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setValues(staff ? { name: staff.name, role: staff.role, email: staff.email, phone: staff.phone } : { name: '', role: '', email: '', phone: '' })
    setHours(staff ? staff.workingHours : NEW_HOURS)
    setServiceIds(staff ? staff.serviceIds : [])
    setActive(staff ? staff.active : true)
    setErrors({})
    setHourErrors({})
  }, [open, staff])

  // Warn when new hours leave booked appointments stranded.
  const stranded = useMemo(
    () =>
      staff
        ? appointmentsOutsideHours({ ...staff, workingHours: hours }, db.appointments, new Date(), db.settings.openingHours).filter(
            (a) => !appointmentsOutsideHours(staff, [a], new Date(), db.settings.openingHours).length,
          )
        : [],
    [staff, hours, db.appointments, db.settings.openingHours],
  )

  const field = (key: keyof Values) => ({
    ...fieldAria(`sf-${key}`, errors[key]),
    value: values[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setValues((v) => ({ ...v, [key]: e.target.value }))
      if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }))
    },
  })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = schema.safeParse(values)
    const nextErrors: Errors = {}
    if (!parsed.success) for (const i of parsed.error.issues) nextErrors[i.path[0] as keyof Values] ??= i.message
    if (serviceIds.length === 0) nextErrors.serviceIds = 'Choose at least one service this person offers'
    const hErr = validateWeekHours(hours)
    setErrors(nextErrors)
    setHourErrors(hErr)
    if (!parsed.success || Object.keys(nextErrors).length || Object.keys(hErr).length) {
      const firstKey = Object.keys(nextErrors)[0]
      if (firstKey) document.getElementById(`sf-${firstKey}`)?.focus()
      return
    }
    setSaving(true)
    try {
      const saved = await mutate((r) =>
        r.saveStaff({ ...parsed.data, id: staff?.id, workingHours: hours, serviceIds, active }),
      )
      toast.success(staff ? 'Changes saved' : 'Staff member added', saved.name)
      onClose()
    } catch (err) {
      toast.error('Could not save', err instanceof Error ? err.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={staff ? `Edit ${staff.name}` : 'Add staff member'}
      description={`${weeklyHours(hours)} hours a week`}
      placement="right"
      initialFocus={first}
      className="sm:max-w-xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="staff-form" variant="primary" disabled={saving}>
            {saving ? 'Saving...' : staff ? 'Save Changes' : 'Add Staff Member'}
          </Button>
        </>
      }
    >
      <form id="staff-form" noValidate onSubmit={submit} className="space-y-5 px-5 pb-5">
        <div className="grid gap-x-3 gap-y-3.5 sm:grid-cols-2">
          <Field label="Name" htmlFor="sf-name" error={errors.name}>
            <Input ref={first} placeholder="Dr Jane Doe" {...field('name')} />
          </Field>
          <Field label="Role" htmlFor="sf-role" error={errors.role}>
            <Input placeholder="General Practitioner" {...field('role')} />
          </Field>
          <Field label="Email" htmlFor="sf-email" error={errors.email}>
            <Input type="email" {...field('email')} />
          </Field>
          <Field label="Phone" htmlFor="sf-phone" error={errors.phone} optional>
            <Input type="tel" {...field('phone')} />
          </Field>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line-soft p-3">
          <Checkbox checked={active} onChange={(e) => setActive(e.target.checked)} className="mt-0.5" />
          <span>
            <span className="block font-semibold text-ink">Taking bookings</span>
            <span className="block text-xs text-muted">Turn off for leave or when someone moves on. Their history is kept.</span>
          </span>
        </label>

        <fieldset aria-describedby={errors.serviceIds ? 'sf-services-error' : undefined}>
          <legend className="label">Services offered</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {db.services.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-line-soft px-3 py-2 hover:border-line-strong">
                <Checkbox
                  checked={serviceIds.includes(s.id)}
                  onChange={(e) => {
                    setServiceIds((ids) => (e.target.checked ? [...ids, s.id] : ids.filter((id) => id !== s.id)))
                    setErrors((er) => ({ ...er, serviceIds: undefined }))
                  }}
                />
                <ServiceIcon icon={s.icon} className="size-4 text-muted" />
                <span className="text-[13px] text-body">{s.name}</span>
              </label>
            ))}
          </div>
          {errors.serviceIds && (
            <p id="sf-services-error" className="mt-1 text-xs text-bad">
              {errors.serviceIds}
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend className="label">Working hours</legend>
          <WeekHoursEditor value={hours} onChange={setHours} errors={hourErrors} onLabel="Works" idPrefix="sf-hours" />
          <p className="mt-1 text-xs text-faint">Bookings are also limited to the clinic opening hours in Settings.</p>
          {stranded.length > 0 && (
            <div role="status" className="mt-3 flex gap-2.5 rounded-xl border border-st-pending/50 bg-st-pending/10 p-3 text-xs text-body">
              <AlertTriangle className="size-4 shrink-0 text-st-pending" aria-hidden />
              <div>
                <p className="font-semibold text-ink">
                  {stranded.length} upcoming {stranded.length === 1 ? 'appointment falls' : 'appointments fall'} outside these hours
                </p>
                <p className="mt-0.5">
                  They stay booked. Move them in the calendar if needed:{' '}
                  {stranded
                    .slice(0, 3)
                    .map((a) => fmt.dayTime(a.start))
                    .join('; ')}
                  {stranded.length > 3 ? ' and more.' : '.'}
                </p>
              </div>
            </div>
          )}
        </fieldset>
      </form>
    </Dialog>
  )
}
