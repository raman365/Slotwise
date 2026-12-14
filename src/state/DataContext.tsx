import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Database, ID, Patient, Service, Staff } from '../types'
import { repo as defaultRepo, type Repository } from '../data/repo'

type Status = 'loading' | 'ready' | 'error'

interface DataApi {
  status: Status
  error: string | null
  db: Database | null
  repo: Repository
  /** Run a write through the repository, then reload so every screen sees the result. */
  mutate: <T>(fn: (repo: Repository) => Promise<T>) => Promise<T>
  /** Change local state immediately (optimistic UI). Call `refresh` or `mutate` to reconcile. */
  patchLocal: (updater: (db: Database) => Database) => void
  refresh: () => Promise<void>
}

const DataContext = createContext<DataApi | null>(null)

export function DataProvider({ children, repository = defaultRepo }: { children: ReactNode; repository?: Repository }) {
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState<string | null>(null)
  const [db, setDb] = useState<Database | null>(null)
  const repoRef = useRef(repository)

  const refresh = useCallback(async () => {
    try {
      const next = await repoRef.current.load()
      setDb(next)
      setStatus('ready')
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load data')
      setStatus('error')
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const mutate = useCallback(
    async <T,>(fn: (repo: Repository) => Promise<T>): Promise<T> => {
      try {
        return await fn(repoRef.current)
      } finally {
        // Reload even on failure so optimistic changes are rolled back.
        await refresh()
      }
    },
    [refresh],
  )

  const patchLocal = useCallback((updater: (db: Database) => Database) => {
    setDb((current) => (current ? updater(current) : current))
  }, [])

  const value = useMemo<DataApi>(
    () => ({ status, error, db, repo: repoRef.current, mutate, patchLocal, refresh }),
    [status, error, db, mutate, patchLocal, refresh],
  )
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataApi {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside <DataProvider>')
  return ctx
}

/** The loaded dataset. Only call below a component that waits for `status === 'ready'`. */
export function useDb(): Database {
  const { db } = useData()
  if (!db) throw new Error('useDb called before data finished loading')
  return db
}

export interface Lookups {
  staffById: Map<ID, Staff>
  serviceById: Map<ID, Service>
  patientById: Map<ID, Patient>
}

export function useLookups(): Lookups {
  const db = useDb()
  return useMemo(
    () => ({
      staffById: new Map(db.staff.map((s) => [s.id, s])),
      serviceById: new Map(db.services.map((s) => [s.id, s])),
      patientById: new Map(db.patients.map((p) => [p.id, p])),
    }),
    [db.staff, db.services, db.patients],
  )
}

export interface Terms {
  /** "Patient" or "Client" */
  person: string
  /** "Patients" or "Clients" */
  people: string
  personLower: string
  peopleLower: string
}

export function termsFor(terminology: Database['settings']['terminology']): Terms {
  const person = terminology === 'clients' ? 'Client' : 'Patient'
  const people = `${person}s`
  return { person, people, personLower: person.toLowerCase(), peopleLower: people.toLowerCase() }
}

/** UI wording for the people being booked, following Settings > Terminology. */
export function useTerms(): Terms {
  const { db } = useData()
  return useMemo(() => termsFor(db?.settings.terminology ?? 'patients'), [db?.settings.terminology])
}
