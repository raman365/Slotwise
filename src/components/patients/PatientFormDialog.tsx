import { useEffect, useRef, useState } from 'react'
import type { Patient } from '../../types'
import { formatUkDate } from '../../lib/dates'
import { useData, useTerms } from '../../state/DataContext'
import { useToast } from '../../state/Toasts'
import { Dialog } from '../ui/Dialog'
import { Button } from '../ui/Button'
import { Field, fieldAria, Input, Textarea } from '../ui/Field'
import { validatePatientForm, type PatientFormErrors, type PatientFormValues } from './patientForm'

const EMPTY: PatientFormValues = {
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  phone: '',
  email: '',
  address: '',
  medicalNotes: '',
}

function valuesFrom(p: Patient | null): PatientFormValues {
  if (!p) return EMPTY
  return {
    firstName: p.firstName,
    lastName: p.lastName,
    dateOfBirth: formatUkDate(p.dateOfBirth),
    phone: p.phone,
    email: p.email,
    address: p.address,
    medicalNotes: p.medicalNotes,
  }
}

interface PatientFormDialogProps {
  open: boolean
  /** The record to edit, or null to add a new one. */
  patient: Patient | null
  onClose: () => void
  onSaved: (patient: Patient) => void
}

export function PatientFormDialog({ open, patient, onClose, onSaved }: PatientFormDialogProps) {
  const { mutate } = useData()
  const terms = useTerms()
  const toast = useToast()
  const [values, setValues] = useState<PatientFormValues>(() => valuesFrom(patient))
  const [errors, setErrors] = useState<PatientFormErrors>({})
  const [saving, setSaving] = useState(false)
  const firstField = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setValues(valuesFrom(patient))
      setErrors({})
    }
  }, [open, patient])

  const set = (key: keyof PatientFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }))
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const result = validatePatientForm(values)
    if (!result.ok) {
      setErrors(result.errors)
      // Move focus to the first field with a problem.
      const first = Object.keys(result.errors)[0]
      if (first) document.getElementById(`pf-${first}`)?.focus()
      return
    }
    setSaving(true)
    try {
      const saved = await mutate((r) => (patient ? r.updatePatient(patient.id, result.data) : r.createPatient(result.data)))
      toast.success(
        patient ? 'Changes saved' : `${terms.person} added`,
        `${saved.firstName} ${saved.lastName}, #${saved.code}`,
      )
      onSaved(saved)
    } catch (err) {
      toast.error('Could not save', err instanceof Error ? err.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  const field = (key: keyof PatientFormValues) => ({
    ...fieldAria(`pf-${key}`, errors[key], key === 'dateOfBirth'),
    value: values[key],
    onChange: set(key),
  })

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={patient ? `Edit ${patient.firstName} ${patient.lastName}` : `Add ${terms.personLower}`}
      description={patient ? `#${patient.code}` : `Create a new ${terms.personLower} record.`}
      placement="right"
      initialFocus={firstField}
      className="sm:max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="patient-form" disabled={saving}>
            {saving ? 'Saving...' : patient ? 'Save Changes' : `Add ${terms.person}`}
          </Button>
        </>
      }
    >
      <form id="patient-form" noValidate onSubmit={submit} className="grid grid-cols-2 gap-x-3 gap-y-3.5 px-5 pb-5">
        <Field label="First name" htmlFor="pf-firstName" error={errors.firstName}>
          <Input ref={firstField} autoComplete="given-name" {...field('firstName')} />
        </Field>
        <Field label="Last name" htmlFor="pf-lastName" error={errors.lastName}>
          <Input autoComplete="family-name" {...field('lastName')} />
        </Field>
        <Field label="Date of birth" htmlFor="pf-dateOfBirth" error={errors.dateOfBirth} hint="dd/mm/yyyy" className="col-span-2 sm:col-span-1">
          <Input inputMode="numeric" placeholder="dd/mm/yyyy" autoComplete="bday" {...field('dateOfBirth')} />
        </Field>
        <Field label="Phone" htmlFor="pf-phone" error={errors.phone} className="col-span-2 sm:col-span-1">
          <Input type="tel" autoComplete="tel" placeholder="07700 900000" {...field('phone')} />
        </Field>
        <Field label="Email" htmlFor="pf-email" error={errors.email} optional className="col-span-2">
          <Input type="email" autoComplete="email" placeholder="name@example.com" {...field('email')} />
        </Field>
        <Field label="Address" htmlFor="pf-address" error={errors.address} optional className="col-span-2">
          <Textarea rows={2} autoComplete="street-address" {...field('address')} />
        </Field>
        <Field
          label="Medical notes"
          htmlFor="pf-medicalNotes"
          error={errors.medicalNotes}
          optional
          className="col-span-2"
        >
          <Textarea rows={3} placeholder="Allergies, conditions, medication" {...field('medicalNotes')} />
        </Field>
      </form>
    </Dialog>
  )
}
