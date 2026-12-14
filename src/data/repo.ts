/**
 * The data layer. Every read and write in the app goes through `Repository`,
 * which is async on purpose: swapping localStorage for Supabase or a REST API
 * means writing one new class that implements this interface. See README.
 */
import type { Appointment, Database, ID, Patient, PatientNote, Service, Settings, Staff } from '../types'
import { fmt } from '../lib/dates'
import { findConflicts, isBlocking, toBookings } from '../lib/scheduling'
import { databaseSchema, firstIssue, settingsSchema } from './schema'
import { DB_VERSION, generateSeed } from './seed'

export type NewAppointment = Omit<Appointment, 'id' | 'createdAt' | 'updatedAt'>
export type AppointmentPatch = Partial<Omit<Appointment, 'id' | 'createdAt' | 'updatedAt'>>
export type NewPatient = Omit<Patient, 'id' | 'code' | 'createdAt' | 'notes' | 'files'> &
  Partial<Pick<Patient, 'notes' | 'files'>>
export type PatientPatch = Partial<Omit<Patient, 'id' | 'code' | 'createdAt'>>

export interface AppointmentQuery {
  from?: Date
  to?: Date
  staffIds?: ID[]
  patientId?: ID
}

export interface Repository {
  /** The whole dataset in one call. Fine for a single clinic; page it when moving to an API. */
  load(): Promise<Database>

  listAppointments(query?: AppointmentQuery): Promise<Appointment[]>
  createAppointment(input: NewAppointment): Promise<Appointment>
  updateAppointment(id: ID, patch: AppointmentPatch): Promise<Appointment>
  updateAppointments(ids: ID[], patch: AppointmentPatch): Promise<Appointment[]>
  deleteAppointment(id: ID): Promise<void>

  listPatients(): Promise<Patient[]>
  createPatient(input: NewPatient): Promise<Patient>
  updatePatient(id: ID, patch: PatientPatch): Promise<Patient>
  addPatientNote(id: ID, note: Pick<PatientNote, 'author' | 'text'>): Promise<Patient>
  deletePatient(id: ID): Promise<void>

  listStaff(): Promise<Staff[]>
  saveStaff(staff: Omit<Staff, 'id'> & { id?: ID }): Promise<Staff>
  deleteStaff(id: ID): Promise<void>

  listServices(): Promise<Service[]>
  saveService(service: Omit<Service, 'id'> & { id?: ID }): Promise<Service>
  /** Replace the list of staff who can deliver a service. */
  setServiceStaff(serviceId: ID, staffIds: ID[]): Promise<Staff[]>
  deleteService(id: ID): Promise<void>

  getSettings(): Promise<Settings>
  updateSettings(patch: Partial<Settings>): Promise<Settings>

  exportData(): Promise<Database>
  /** Replace everything with an exported dataset. Throws with a readable message when invalid. */
  importData(data: unknown): Promise<Database>
  resetDemoData(): Promise<Database>
}

export class RepositoryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RepositoryError'
  }
}

const DB_KEY = 'slotwise.db.v1'
const META_KEY = 'slotwise.meta.v1'

interface Meta {
  /** Day the demo data was generated (yyyy-MM-dd). */
  seededOn: string
  /** True once the user changes anything; unmodified demo data is refreshed each day. */
  modified: boolean
}

const clone = <T>(value: T): T => structuredClone(value)
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export function newId(prefix: string): ID {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `${prefix}_${random}`
}

export interface LocalRepositoryOptions {
  /** Defaults to window.localStorage. Pass null to keep data in memory only (tests). */
  storage?: Storage | null
  /** Simulated network latency so loading states are real. */
  latencyMs?: number
  /** Clock, injectable for tests. */
  now?: () => Date
}

export class LocalStorageRepository implements Repository {
  private db: Database | null = null
  private readonly storage: Storage | null
  private readonly latencyMs: number
  private readonly now: () => Date

  constructor(options: LocalRepositoryOptions = {}) {
    this.storage =
      options.storage !== undefined ? options.storage : typeof localStorage !== 'undefined' ? localStorage : null
    this.latencyMs = options.latencyMs ?? 120
    this.now = options.now ?? (() => new Date())
  }

  // ---------- internals ----------

  private readMeta(): Meta | null {
    try {
      const raw = this.storage?.getItem(META_KEY)
      return raw ? (JSON.parse(raw) as Meta) : null
    } catch {
      return null
    }
  }

  private writeMeta(meta: Meta) {
    this.storage?.setItem(META_KEY, JSON.stringify(meta))
  }

  private seedFresh(): Database {
    const db = generateSeed(this.now())
    this.db = db
    this.storage?.setItem(DB_KEY, JSON.stringify(db))
    this.writeMeta({ seededOn: fmt.iso(this.now()), modified: false })
    return db
  }

  private readFromStorage(): Database {
    const raw = this.storage?.getItem(DB_KEY)
    const meta = this.readMeta()
    if (!raw || !meta) return this.seedFresh()
    // Untouched demo data from an earlier day: regenerate so dates stay current.
    if (!meta.modified && meta.seededOn !== fmt.iso(this.now())) return this.seedFresh()
    try {
      const parsed = databaseSchema.safeParse(JSON.parse(raw))
      if (!parsed.success || parsed.data.version !== DB_VERSION) return this.seedFresh()
      return parsed.data as Database
    } catch {
      return this.seedFresh()
    }
  }

  private async open(): Promise<Database> {
    if (this.latencyMs > 0) await delay(this.latencyMs)
    if (!this.db) this.db = this.readFromStorage()
    return this.db
  }

  private commit(db: Database) {
    this.db = db
    try {
      this.storage?.setItem(DB_KEY, JSON.stringify(db))
      const meta = this.readMeta()
      this.writeMeta({ seededOn: meta?.seededOn ?? fmt.iso(this.now()), modified: true })
    } catch {
      throw new RepositoryError('Could not save. Browser storage may be full or disabled.')
    }
  }

  private stamp(): string {
    return this.now().toISOString()
  }

  // ---------- whole dataset ----------

  async load(): Promise<Database> {
    return clone(await this.open())
  }

  // ---------- appointments ----------

  async listAppointments(query: AppointmentQuery = {}): Promise<Appointment[]> {
    const db = await this.open()
    const from = query.from?.getTime() ?? -Infinity
    const to = query.to?.getTime() ?? Infinity
    return clone(
      db.appointments.filter((a) => {
        const t = Date.parse(a.start)
        if (t < from || t > to) return false
        if (query.staffIds && !query.staffIds.includes(a.staffId)) return false
        if (query.patientId && a.patientId !== query.patientId) return false
        return true
      }),
    )
  }

  async createAppointment(input: NewAppointment): Promise<Appointment> {
    const db = await this.open()
    // The screens only offer free times; this guards against two people taking the same slot.
    if (isBlocking(input.status)) {
      const [candidate] = toBookings([{ ...input, id: '', createdAt: '', updatedAt: '' }], db.services)
      const others = toBookings(db.appointments.filter((a) => isBlocking(a.status)), db.services)
      if (candidate && findConflicts(candidate, others).length > 0) {
        throw new RepositoryError('That time has just been taken. Please choose another.')
      }
    }
    const at = this.stamp()
    const appointment: Appointment = { ...input, id: newId('apt'), createdAt: at, updatedAt: at }
    this.commit({ ...db, appointments: [...db.appointments, appointment] })
    return clone(appointment)
  }

  async updateAppointment(id: ID, patch: AppointmentPatch): Promise<Appointment> {
    const [updated] = await this.updateAppointments([id], patch)
    if (!updated) throw new RepositoryError('That appointment no longer exists.')
    return updated
  }

  async updateAppointments(ids: ID[], patch: AppointmentPatch): Promise<Appointment[]> {
    const db = await this.open()
    const wanted = new Set(ids)
    const at = this.stamp()
    const updated: Appointment[] = []
    const appointments = db.appointments.map((a) => {
      if (!wanted.has(a.id)) return a
      const next = { ...a, ...patch, id: a.id, updatedAt: at }
      updated.push(next)
      return next
    })
    if (updated.length === 0) throw new RepositoryError('None of those appointments exist any more.')
    this.commit({ ...db, appointments })
    return clone(updated)
  }

  async deleteAppointment(id: ID): Promise<void> {
    const db = await this.open()
    this.commit({ ...db, appointments: db.appointments.filter((a) => a.id !== id) })
  }

  // ---------- patients ----------

  async listPatients(): Promise<Patient[]> {
    return clone((await this.open()).patients)
  }

  async createPatient(input: NewPatient): Promise<Patient> {
    const db = await this.open()
    const highest = db.patients.reduce((max, p) => Math.max(max, Number(p.code.replace(/\D/g, '')) || 0), 1000)
    const patient: Patient = {
      notes: [],
      files: [],
      ...input,
      id: newId('pat'),
      code: `P${highest + 1}`,
      createdAt: this.stamp(),
    }
    this.commit({ ...db, patients: [...db.patients, patient] })
    return clone(patient)
  }

  async updatePatient(id: ID, patch: PatientPatch): Promise<Patient> {
    const db = await this.open()
    const current = db.patients.find((p) => p.id === id)
    if (!current) throw new RepositoryError('That record no longer exists.')
    const next: Patient = { ...current, ...patch, id: current.id, code: current.code }
    this.commit({ ...db, patients: db.patients.map((p) => (p.id === id ? next : p)) })
    return clone(next)
  }

  async addPatientNote(id: ID, note: Pick<PatientNote, 'author' | 'text'>): Promise<Patient> {
    const db = await this.open()
    const current = db.patients.find((p) => p.id === id)
    if (!current) throw new RepositoryError('That record no longer exists.')
    const entry: PatientNote = { ...note, id: newId('note'), createdAt: this.stamp() }
    return this.updatePatient(id, { notes: [entry, ...current.notes] })
  }

  async deletePatient(id: ID): Promise<void> {
    const db = await this.open()
    this.commit({
      ...db,
      patients: db.patients.filter((p) => p.id !== id),
      appointments: db.appointments.filter((a) => a.patientId !== id),
    })
  }

  // ---------- staff ----------

  async listStaff(): Promise<Staff[]> {
    return clone((await this.open()).staff)
  }

  async saveStaff(input: Omit<Staff, 'id'> & { id?: ID }): Promise<Staff> {
    const db = await this.open()
    const staff: Staff = { ...input, id: input.id ?? newId('stf') }
    const exists = db.staff.some((s) => s.id === staff.id)
    this.commit({
      ...db,
      staff: exists ? db.staff.map((s) => (s.id === staff.id ? staff : s)) : [...db.staff, staff],
    })
    return clone(staff)
  }

  async deleteStaff(id: ID): Promise<void> {
    const db = await this.open()
    if (db.appointments.some((a) => a.staffId === id)) {
      throw new RepositoryError('This person has appointments. Mark them as inactive instead.')
    }
    this.commit({ ...db, staff: db.staff.filter((s) => s.id !== id) })
  }

  // ---------- services ----------

  async listServices(): Promise<Service[]> {
    return clone((await this.open()).services)
  }

  async saveService(input: Omit<Service, 'id'> & { id?: ID }): Promise<Service> {
    const db = await this.open()
    const service: Service = { ...input, id: input.id ?? newId('svc') }
    const exists = db.services.some((s) => s.id === service.id)
    this.commit({
      ...db,
      services: exists ? db.services.map((s) => (s.id === service.id ? service : s)) : [...db.services, service],
    })
    return clone(service)
  }

  async setServiceStaff(serviceId: ID, staffIds: ID[]): Promise<Staff[]> {
    const db = await this.open()
    const wanted = new Set(staffIds)
    const staff = db.staff.map((s) => {
      const has = s.serviceIds.includes(serviceId)
      if (wanted.has(s.id) && !has) return { ...s, serviceIds: [...s.serviceIds, serviceId] }
      if (!wanted.has(s.id) && has) return { ...s, serviceIds: s.serviceIds.filter((id) => id !== serviceId) }
      return s
    })
    this.commit({ ...db, staff })
    return clone(staff)
  }

  async deleteService(id: ID): Promise<void> {
    const db = await this.open()
    if (db.appointments.some((a) => a.serviceId === id)) {
      throw new RepositoryError('This service has appointments booked against it, so it cannot be deleted.')
    }
    this.commit({
      ...db,
      services: db.services.filter((s) => s.id !== id),
      staff: db.staff.map((s) => ({ ...s, serviceIds: s.serviceIds.filter((sid) => sid !== id) })),
    })
  }

  // ---------- settings ----------

  async getSettings(): Promise<Settings> {
    return clone((await this.open()).settings)
  }

  async updateSettings(patch: Partial<Settings>): Promise<Settings> {
    const db = await this.open()
    const parsed = settingsSchema.safeParse({ ...db.settings, ...patch })
    if (!parsed.success) throw new RepositoryError(firstIssue(parsed.error))
    const settings = parsed.data as Settings
    this.commit({ ...db, settings })
    return clone(settings)
  }

  // ---------- import / export ----------

  async exportData(): Promise<Database> {
    return clone(await this.open())
  }

  async importData(data: unknown): Promise<Database> {
    await this.open()
    const parsed = databaseSchema.safeParse(data)
    if (!parsed.success) throw new RepositoryError(`That file is not a Slotwise export. ${firstIssue(parsed.error)}`)
    const db = { ...(parsed.data as Database), version: DB_VERSION }
    this.commit(db)
    return clone(db)
  }

  async resetDemoData(): Promise<Database> {
    await this.open()
    return clone(this.seedFresh())
  }
}

/** The app-wide repository instance. Replace this line to change backends. */
export const repo: Repository = new LocalStorageRepository()
