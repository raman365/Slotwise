/**
 * Domain model for Slotwise. Everything the UI reads goes through these types,
 * so a future backend only has to return the same shapes.
 */

export type ID = string

/** ISO weekday: 1 = Monday ... 7 = Sunday (matches date-fns getISODay). */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7
export const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7]

/** A time of day as "HH:mm" in 24-hour format. */
export type TimeOfDay = string

export interface DayHours {
  start: TimeOfDay
  end: TimeOfDay
}

/** Hours per weekday; null means closed / not working that day. */
export type WeekHours = Record<Weekday, DayHours | null>

export type TileColor = 'mint' | 'lavender' | 'lemon' | 'sky' | 'peach' | 'rose'
export const TILE_COLORS: TileColor[] = ['mint', 'lavender', 'lemon', 'sky', 'peach', 'rose']

export type ServiceIcon =
  | 'stethoscope'
  | 'heart'
  | 'clipboard'
  | 'tooth'
  | 'baby'
  | 'face'
  | 'activity'
  | 'syringe'
  | 'eye'
  | 'brain'

export interface Service {
  id: ID
  name: string
  description: string
  durationMin: number
  /** Minutes kept free after the appointment ends (cleaning, notes). */
  bufferMin: number
  color: TileColor
  icon: ServiceIcon
}

export interface Staff {
  id: ID
  name: string
  /** Job title shown under the name, e.g. "General Practitioner". */
  role: string
  email: string
  phone: string
  workingHours: WeekHours
  /** Services this person is qualified to deliver. */
  serviceIds: ID[]
  active: boolean
}

export interface PatientNote {
  id: ID
  createdAt: string
  author: string
  text: string
}

export interface PatientFile {
  id: ID
  name: string
  kind: 'pdf' | 'image' | 'doc'
  sizeKb: number
  uploadedAt: string
}

export interface Patient {
  id: ID
  /** Human friendly reference, e.g. "P1001". */
  code: string
  firstName: string
  lastName: string
  /** yyyy-MM-dd */
  dateOfBirth: string
  email: string
  phone: string
  address: string
  medicalNotes: string
  notes: PatientNote[]
  files: PatientFile[]
  createdAt: string
}

export type AppointmentStatus =
  | 'pending'
  | 'scheduled'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show'

export const APPOINTMENT_STATUSES: AppointmentStatus[] = [
  'pending',
  'scheduled',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
]

export interface Appointment {
  id: ID
  patientId: ID
  staffId: ID
  serviceId: ID
  /** ISO 8601 timestamps. */
  start: string
  end: string
  status: AppointmentStatus
  notes: string
  source: 'admin' | 'online'
  createdAt: string
  updatedAt: string
}

export type Terminology = 'patients' | 'clients'

export interface Settings {
  businessName: string
  openingHours: WeekHours
  /** Granularity of bookable start times, in minutes. */
  slotIntervalMin: number
  /** Buffer applied to new services by default, in minutes. */
  defaultBufferMin: number
  terminology: Terminology
  /** Name of the signed-in demo user, shown in the top bar. */
  currentUser: string
}

/** The full persisted dataset. Used for export / import and seeding. */
export interface Database {
  version: number
  generatedAt: string
  settings: Settings
  staff: Staff[]
  services: Service[]
  patients: Patient[]
  appointments: Appointment[]
}
