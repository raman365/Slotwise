/**
 * Zod schemas for persisted data. Used to validate imports and anything read
 * back from storage, so a corrupt or hand-edited file cannot break the app.
 */
import { z } from 'zod'
import { APPOINTMENT_STATUSES, TILE_COLORS } from '../types'

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour time, for example 09:30')
const isoDateTime = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Not a valid date and time')

export const dayHoursSchema = z
  .object({ start: time, end: time })
  .refine((d) => d.start < d.end, { message: 'Closing time must be after opening time', path: ['end'] })

export const weekHoursSchema = z.object({
  1: dayHoursSchema.nullable(),
  2: dayHoursSchema.nullable(),
  3: dayHoursSchema.nullable(),
  4: dayHoursSchema.nullable(),
  5: dayHoursSchema.nullable(),
  6: dayHoursSchema.nullable(),
  7: dayHoursSchema.nullable(),
})

export const serviceSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Enter a name'),
  description: z.string(),
  durationMin: z.number().int().min(5, 'At least 5 minutes').max(480, 'At most 8 hours'),
  bufferMin: z.number().int().min(0, 'Cannot be negative').max(120, 'At most 120 minutes'),
  color: z.enum(TILE_COLORS),
  icon: z.enum(['stethoscope', 'heart', 'clipboard', 'tooth', 'baby', 'face', 'activity', 'syringe', 'eye', 'brain']),
})

export const staffSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Enter a name'),
  role: z.string().trim().min(1, 'Enter a role'),
  email: z.email('Enter a valid email address'),
  phone: z.string(),
  workingHours: weekHoursSchema,
  serviceIds: z.array(z.string()),
  active: z.boolean(),
})

export const patientSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  firstName: z.string().trim().min(1, 'Enter a first name'),
  lastName: z.string().trim().min(1, 'Enter a last name'),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date of birth'),
  email: z.union([z.email('Enter a valid email address'), z.literal('')]),
  phone: z.string(),
  address: z.string(),
  medicalNotes: z.string(),
  notes: z.array(
    z.object({ id: z.string(), createdAt: isoDateTime, author: z.string(), text: z.string() }),
  ),
  files: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.enum(['pdf', 'image', 'doc']),
      sizeKb: z.number(),
      uploadedAt: isoDateTime,
    }),
  ),
  createdAt: isoDateTime,
})

export const appointmentSchema = z
  .object({
    id: z.string().min(1),
    patientId: z.string().min(1),
    staffId: z.string().min(1),
    serviceId: z.string().min(1),
    start: isoDateTime,
    end: isoDateTime,
    status: z.enum(APPOINTMENT_STATUSES),
    notes: z.string(),
    source: z.enum(['admin', 'online']),
    createdAt: isoDateTime,
    updatedAt: isoDateTime,
  })
  .refine((a) => Date.parse(a.end) > Date.parse(a.start), { message: 'End must be after start', path: ['end'] })

export const settingsSchema = z.object({
  businessName: z.string().trim().min(1, 'Enter a business name'),
  openingHours: weekHoursSchema,
  slotIntervalMin: z.number().int().refine((n) => [5, 10, 15, 20, 30, 60].includes(n), 'Choose 5, 10, 15, 20, 30 or 60'),
  defaultBufferMin: z.number().int().min(0).max(120),
  terminology: z.enum(['patients', 'clients']),
  currentUser: z.string().trim().min(1),
})

export const databaseSchema = z.object({
  version: z.number().int(),
  generatedAt: isoDateTime,
  settings: settingsSchema,
  staff: z.array(staffSchema),
  services: z.array(serviceSchema),
  patients: z.array(patientSchema),
  appointments: z.array(appointmentSchema),
})

/** First error as one readable line, e.g. "appointments.3.end: End must be after start". */
export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0]
  if (!issue) return 'The data is not valid'
  const path = issue.path.join('.')
  return path ? `${path}: ${issue.message}` : issue.message
}
