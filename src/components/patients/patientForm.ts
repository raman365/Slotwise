import { z } from 'zod'
import { parseUkDate } from '../../lib/dates'

export interface PatientFormValues {
  firstName: string
  lastName: string
  dateOfBirth: string
  phone: string
  email: string
  address: string
  medicalNotes: string
}

/** Validates what people type; dateOfBirth comes in as dd/mm/yyyy and leaves as yyyy-MM-dd. */
export function patientFormSchema(today: Date = new Date()) {
  return z.object({
    firstName: z.string().trim().min(1, 'Enter a first name').max(60, 'Keep the first name under 60 characters'),
    lastName: z.string().trim().min(1, 'Enter a last name').max(60, 'Keep the last name under 60 characters'),
    dateOfBirth: z
      .string()
      .trim()
      .min(1, 'Enter a date of birth')
      .transform((v, ctx) => {
        const iso = parseUkDate(v)
        if (!iso) {
          ctx.addIssue({ code: 'custom', message: 'Enter a real date as dd/mm/yyyy, for example 14/03/1988' })
          return z.NEVER
        }
        const d = new Date(`${iso}T00:00:00`)
        if (d > today) {
          ctx.addIssue({ code: 'custom', message: 'Date of birth cannot be in the future' })
          return z.NEVER
        }
        if (today.getFullYear() - d.getFullYear() > 120) {
          ctx.addIssue({ code: 'custom', message: 'Check the year, that is more than 120 years ago' })
          return z.NEVER
        }
        return iso
      }),
    phone: z
      .string()
      .trim()
      .min(1, 'Enter a phone number')
      .refine((v) => /^\+?[\d\s()-]+$/.test(v) && v.replace(/\D/g, '').length >= 10, 'Enter a phone number with at least 10 digits'),
    email: z.union([z.literal(''), z.email('Enter a valid email address, like name@example.com')]),
    address: z.string().trim().max(200),
    medicalNotes: z.string().trim().max(1000, 'Keep medical notes under 1000 characters'),
  })
}

export type PatientFormErrors = Partial<Record<keyof PatientFormValues, string>>

export function validatePatientForm(values: PatientFormValues, today?: Date) {
  const parsed = patientFormSchema(today).safeParse({ ...values, email: values.email.trim() })
  if (parsed.success) return { ok: true as const, data: parsed.data }
  const errors: PatientFormErrors = {}
  for (const issue of parsed.error.issues) errors[issue.path[0] as keyof PatientFormValues] ??= issue.message
  return { ok: false as const, errors }
}
