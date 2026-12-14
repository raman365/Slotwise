/**
 * Deterministic demo data. The same seed always produces the same clinic, with
 * appointment dates placed relative to `today` so the app always looks live.
 */
import { addDays, addMinutes, differenceInCalendarDays, startOfDay, subDays } from 'date-fns'
import type {
  Appointment,
  AppointmentStatus,
  Database,
  DayHours,
  Patient,
  PatientFile,
  PatientNote,
  Service,
  Settings,
  Staff,
  Weekday,
  WeekHours,
} from '../types'
import { getAvailableSlots, hasConflict, toBookings } from '../lib/scheduling'
import { ageOn, fmt } from '../lib/dates'
import { createRng, type Rng } from './rng'

export const SEED = 20240805
export const DB_VERSION = 1

/** How far back and forward the generated diary reaches. */
export const PAST_DAYS = 42
export const FUTURE_DAYS = 21
export const TARGET_APPOINTMENTS = 180

const h = (start: string, end: string): DayHours => ({ start, end })

export function weekHours(spec: Partial<Record<Weekday, DayHours>>): WeekHours {
  return {
    1: spec[1] ?? null,
    2: spec[2] ?? null,
    3: spec[3] ?? null,
    4: spec[4] ?? null,
    5: spec[5] ?? null,
    6: spec[6] ?? null,
    7: spec[7] ?? null,
  }
}

export const DEFAULT_OPENING_HOURS: WeekHours = weekHours({
  1: h('08:00', '18:00'),
  2: h('08:00', '18:00'),
  3: h('08:00', '18:00'),
  4: h('08:00', '18:00'),
  5: h('08:00', '18:00'),
  6: h('09:00', '13:00'),
})

export const DEFAULT_SETTINGS: Settings = {
  businessName: 'Riverside Health Clinic',
  openingHours: DEFAULT_OPENING_HOURS,
  slotIntervalMin: 15,
  defaultBufferMin: 5,
  terminology: 'patients',
  currentUser: 'Jess Morgan',
}

export const SEED_SERVICES: Service[] = [
  {
    id: 'svc_general',
    name: 'General Check-Up',
    description: 'Routine consultation and health review',
    durationMin: 30,
    bufferMin: 5,
    color: 'lavender',
    icon: 'stethoscope',
  },
  {
    id: 'svc_heart',
    name: 'Heart Check-Up',
    description: 'Blood pressure, ECG and heart health review',
    durationMin: 45,
    bufferMin: 10,
    color: 'lemon',
    icon: 'heart',
  },
  {
    id: 'svc_physical',
    name: 'Physical Control',
    description: 'Mobility, strength and musculoskeletal assessment',
    durationMin: 60,
    bufferMin: 10,
    color: 'sky',
    icon: 'clipboard',
  },
  {
    id: 'svc_dental',
    name: 'Dental Check-Up',
    description: 'Examination, scale and polish, and advice',
    durationMin: 30,
    bufferMin: 10,
    color: 'mint',
    icon: 'tooth',
  },
  {
    id: 'svc_child',
    name: 'Child Check-Up',
    description: 'Growth, development and vaccination review',
    durationMin: 30,
    bufferMin: 5,
    color: 'peach',
    icon: 'baby',
  },
  {
    id: 'svc_derm',
    name: 'Dermatology',
    description: 'Skin, mole and rash assessment',
    durationMin: 30,
    bufferMin: 5,
    color: 'rose',
    icon: 'face',
  },
]

export const SEED_STAFF: Staff[] = [
  {
    id: 'stf_okafor',
    name: 'Dr Amara Okafor',
    role: 'General Practitioner',
    email: 'amara.okafor@example.com',
    phone: '07700 900101',
    workingHours: weekHours({
      1: h('08:00', '17:00'),
      2: h('08:00', '17:00'),
      3: h('08:00', '17:00'),
      4: h('08:00', '17:00'),
      5: h('08:00', '16:00'),
    }),
    serviceIds: ['svc_general', 'svc_heart', 'svc_physical'],
    active: true,
  },
  {
    id: 'stf_hartley',
    name: 'Dr Tom Hartley',
    role: 'Dermatologist',
    email: 'tom.hartley@example.com',
    phone: '07700 900102',
    workingHours: weekHours({
      1: h('09:00', '17:00'),
      2: h('09:00', '17:00'),
      4: h('09:00', '17:00'),
      5: h('09:00', '13:00'),
    }),
    serviceIds: ['svc_derm', 'svc_general'],
    active: true,
  },
  {
    id: 'stf_raman',
    name: 'Dr Priya Raman',
    role: 'Paediatrician',
    email: 'priya.raman@example.com',
    phone: '07700 900103',
    workingHours: weekHours({
      1: h('08:30', '16:30'),
      2: h('08:30', '16:30'),
      3: h('08:30', '16:30'),
      4: h('08:30', '16:30'),
    }),
    serviceIds: ['svc_child', 'svc_general'],
    active: true,
  },
  {
    id: 'stf_price',
    name: 'Dr Owen Price',
    role: 'Dentist',
    email: 'owen.price@example.com',
    phone: '07700 900104',
    workingHours: weekHours({
      1: h('09:00', '18:00'),
      2: h('09:00', '18:00'),
      3: h('09:00', '18:00'),
      4: h('09:00', '18:00'),
      5: h('09:00', '17:00'),
      6: h('09:00', '13:00'),
    }),
    serviceIds: ['svc_dental'],
    active: true,
  },
  {
    id: 'stf_brennan',
    name: 'Sophie Brennan',
    role: 'Physiotherapist',
    email: 'sophie.brennan@example.com',
    phone: '07700 900105',
    workingHours: weekHours({
      2: h('10:00', '18:00'),
      3: h('10:00', '18:00'),
      4: h('10:00', '18:00'),
      5: h('10:00', '18:00'),
      6: h('09:00', '13:00'),
    }),
    serviceIds: ['svc_physical'],
    active: true,
  },
]

const FIRST_NAMES = [
  'Oliver', 'Amelia', 'George', 'Isla', 'Harry', 'Ava', 'Jack', 'Mia', 'Noah', 'Grace',
  'Leo', 'Freya', 'Arthur', 'Poppy', 'Oscar', 'Evie', 'Charlie', 'Sophia', 'Alfie', 'Ella',
  'Theo', 'Lily', 'Henry', 'Ivy', 'Thomas', 'Rosie', 'William', 'Florence', 'Archie', 'Daisy',
  'Joshua', 'Imogen', 'Samuel', 'Hannah', 'Rohan', 'Aisha', 'Kwame', 'Mei', 'Callum', 'Niamh',
] as const

const LAST_NAMES = [
  'Taylor', 'Brown', 'Wilson', 'Evans', 'Thomas', 'Roberts', 'Walker', 'Wright', 'Hughes', 'Green',
  'Hall', 'Wood', 'Clarke', 'Patel', 'Khan', 'Murphy', 'Bennett', 'Morris', 'Price', 'Shaw',
  'Lloyd', 'Kaur', 'Ellis', 'Mason', 'Bell', 'Cooper', 'Ward', 'Fisher', 'Hunt', 'Doyle',
] as const

const STREETS = [
  'Maple Road', 'Church Lane', 'Victoria Street', 'Mill Close', 'Park Avenue', 'Station Road',
  'Orchard Way', 'Highfield Road', 'The Crescent', 'Kingsway', 'Willow Grove', 'Elm Terrace',
] as const

const TOWNS = ['London', 'Bristol', 'Leeds', 'Manchester', 'York', 'Bath', 'Norwich', 'Cardiff'] as const

const MEDICAL_NOTES = [
  'No known allergies',
  'No known allergies',
  'No known allergies',
  'Penicillin allergy',
  'Asthma, uses a salbutamol inhaler',
  'Type 2 diabetes, diet controlled',
  'Hypertension, on amlodipine',
  'Hay fever in summer months',
  'Latex allergy',
  'Eczema, uses emollients daily',
] as const

const NOTE_TEXTS = [
  'Prefers morning appointments.',
  'Reminded about annual review. Will book after holiday.',
  'Called to ask about test results. Advised to book a follow up.',
  'Requested text reminders instead of email.',
  'Brings a carer to appointments. Allow extra time.',
  'Moved house recently. Address updated.',
] as const

const FILE_TEMPLATES: Omit<PatientFile, 'id' | 'uploadedAt'>[] = [
  { name: 'Blood test results.pdf', kind: 'pdf', sizeKb: 182 },
  { name: 'Referral letter.pdf', kind: 'pdf', sizeKb: 96 },
  { name: 'Consent form signed.pdf', kind: 'pdf', sizeKb: 64 },
  { name: 'X-ray left knee.jpg', kind: 'image', sizeKb: 1480 },
  { name: 'Skin photo forearm.jpg', kind: 'image', sizeKb: 920 },
  { name: 'Care plan.docx', kind: 'doc', sizeKb: 48 },
]

const APPOINTMENT_NOTES = [
  'First visit',
  'Follow up from last review',
  'Asked for an afternoon slot if possible',
  'Bring list of current medication',
  'Results to discuss',
  'Running a little late, called ahead',
] as const

function makePatients(rng: Rng, today: Date): Patient[] {
  const patients: Patient[] = []
  const usedNames = new Set<string>()
  for (let i = 0; i < 40; i++) {
    let first: string
    let last: string
    do {
      first = rng.pick(FIRST_NAMES)
      last = rng.pick(LAST_NAMES)
    } while (usedNames.has(`${first} ${last}`))
    usedNames.add(`${first} ${last}`)

    // Roughly one in five are children so the paediatric diary has patients.
    const isChild = i % 5 === 2
    const age = isChild ? rng.int(1, 14) : rng.int(19, 84)
    const dob = subDays(today, age * 365 + rng.int(0, 364))
    const createdAt = subDays(today, rng.int(60, 900))

    const notes: PatientNote[] = []
    const noteCount = rng.int(0, 2)
    for (let n = 0; n < noteCount; n++) {
      notes.push({
        id: `note_${1001 + i}_${n}`,
        createdAt: subDays(today, rng.int(3, 120)).toISOString(),
        author: rng.pick(['Jess Morgan', 'Reception', 'Dr Amara Okafor']),
        text: rng.pick(NOTE_TEXTS),
      })
    }
    notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

    const files: PatientFile[] = rng
      .shuffle(FILE_TEMPLATES)
      .slice(0, rng.int(0, 3))
      .map((tpl, n) => ({
        ...tpl,
        id: `file_${1001 + i}_${n}`,
        uploadedAt: subDays(today, rng.int(5, 200)).toISOString(),
      }))

    patients.push({
      id: `pat_${1001 + i}`,
      code: `P${1001 + i}`,
      firstName: first,
      lastName: last,
      dateOfBirth: fmt.iso(dob),
      email: `${first}.${last}@example.com`.toLowerCase(),
      phone: `07700 900${String(200 + i * 7).padStart(3, '0')}`,
      address: `${rng.int(1, 120)} ${rng.pick(STREETS)}, ${rng.pick(TOWNS)}`,
      medicalNotes: rng.pick(MEDICAL_NOTES),
      notes,
      files,
      createdAt: createdAt.toISOString(),
    })
  }
  return patients
}

/** Pick from a weighted table using a roll in [0, 1). */
function fromTable<T>(roll: number, table: readonly (readonly [T, number])[]): T {
  const total = table.reduce((sum, [, w]) => sum + w, 0)
  let r = roll * total
  for (const [item, w] of table) {
    r -= w
    if (r < 0) return item
  }
  return (table[table.length - 1] as readonly [T, number])[0]
}

function pickStatus(rng: Rng, start: Date, end: Date, now: Date, daysAhead: number): AppointmentStatus {
  // Always draw exactly one number so the rest of the sequence does not depend on the time of day.
  const roll = rng.next()
  if (end <= now) {
    return fromTable<AppointmentStatus>(roll, [
      ['completed', 82],
      ['cancelled', 10],
      ['no_show', 8],
    ])
  }
  if (start <= now) return 'in_progress'
  if (daysAhead <= 2) {
    return fromTable<AppointmentStatus>(roll, [
      ['confirmed', 62],
      ['scheduled', 22],
      ['pending', 11],
      ['cancelled', 5],
    ])
  }
  return fromTable<AppointmentStatus>(roll, [
    ['scheduled', 44],
    ['confirmed', 26],
    ['pending', 24],
    ['cancelled', 6],
  ])
}

/** Relative weight of a staff-day: busier around today, quieter further out. */
function dayWeight(offset: number): number {
  if (offset === 0) return 4
  if (Math.abs(offset) <= 6) return 2.2
  if (offset < 0) return 1
  return 0.8
}

function makeAppointments(
  rng: Rng,
  today: Date,
  now: Date,
  staff: Staff[],
  services: Service[],
  patients: Patient[],
  settings: Settings,
): Appointment[] {
  const children = patients.filter((p) => ageOn(p.dateOfBirth, today) < 16)
  const adults = patients.filter((p) => !children.includes(p))

  // Every (staff, day) pair the clinic is open, with a weight.
  const staffDays: (readonly [{ staff: Staff; day: Date; offset: number }, number])[] = []
  for (let offset = -PAST_DAYS; offset <= FUTURE_DAYS; offset++) {
    const day = addDays(today, offset)
    for (const s of staff) {
      staffDays.push([{ staff: s, day, offset }, dayWeight(offset)] as const)
    }
  }

  const appointments: Appointment[] = []
  const servicesById = new Map(services.map((s) => [s.id, s]))
  let attempts = 0
  while (appointments.length < TARGET_APPOINTMENTS && attempts < TARGET_APPOINTMENTS * 20) {
    attempts++
    const { staff: s, day, offset } = rng.weighted(staffDays)
    const service = servicesById.get(rng.pick(s.serviceIds))
    if (!service) continue
    const slots = getAvailableSlots(s, service, day, {
      appointments,
      services,
      slotIntervalMin: settings.slotIntervalMin,
      openingHours: settings.openingHours,
      now: new Date(0), // allow past slots: we are writing history
    })
    if (slots.length === 0) continue
    // Favour on-the-hour and half-hour starts, like a real diary.
    const tidy = slots.filter((sl) => sl.start.getMinutes() % 30 === 0)
    const slot = rng.pick(tidy.length > 0 && rng.chance(0.8) ? tidy : slots)

    const pool = service.id === 'svc_child' ? children : service.id === 'svc_general' ? patients : adults
    const patient = rng.pick(pool)
    const candidate = {
      staffId: s.id,
      patientId: patient.id,
      start: slot.start,
      end: slot.end,
      bufferMin: service.bufferMin,
    }
    if (hasConflict(candidate, toBookings(appointments, services))) continue

    const status = pickStatus(rng, slot.start, slot.end, now, offset)
    const onlineRoll = rng.chance(0.25)
    const online = status === 'pending' || onlineRoll
    const withNote = rng.chance(0.3)
    const note = rng.pick(APPOINTMENT_NOTES)
    const createdAt = subDays(slot.start, rng.int(1, 21))
    appointments.push({
      id: `apt_${String(appointments.length + 1).padStart(4, '0')}`,
      patientId: patient.id,
      staffId: s.id,
      serviceId: service.id,
      start: slot.start.toISOString(),
      end: slot.end.toISOString(),
      status,
      notes: withNote ? note : '',
      source: online ? 'online' : 'admin',
      createdAt: createdAt.toISOString(),
      updatedAt: (status === 'completed' ? addMinutes(slot.end, 2) : createdAt).toISOString(),
    })
  }
  return appointments.sort((a, b) => a.start.localeCompare(b.start))
}

/**
 * Build the full demo database.
 * @param now   The current moment; appointments are spread around it.
 * @param seed  Change to get a different but still deterministic clinic.
 */
export function generateSeed(now: Date = new Date(), seed: number = SEED): Database {
  const rng = createRng(seed)
  const today = startOfDay(now)
  const settings: Settings = structuredClone(DEFAULT_SETTINGS)
  const staff = structuredClone(SEED_STAFF)
  const services = structuredClone(SEED_SERVICES)
  const patients = makePatients(rng, today)
  const appointments = makeAppointments(rng, today, now, staff, services, patients, settings)
  return {
    version: DB_VERSION,
    generatedAt: now.toISOString(),
    settings,
    staff,
    services,
    patients,
    appointments,
  }
}

/** Whole days between when a dataset was generated and now. */
export function seedAgeInDays(db: Pick<Database, 'generatedAt'>, now: Date = new Date()): number {
  return differenceInCalendarDays(now, new Date(db.generatedAt))
}
