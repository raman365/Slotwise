import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
  FileImage,
  FileText,
  FileType2,
  HeartPulse,
  Mail,
  MapPin,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Phone,
  Plus,
  Search,
  SearchX,
  Trash2,
  Upload,
  UserRound,
  UsersRound,
} from 'lucide-react'
import type { Appointment, Patient, PatientFile } from '../types'
import { useData, useDb, useLookups, useTerms } from '../state/DataContext'
import { useToast } from '../state/Toasts'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useNow } from '../hooks/useNow'
import { ageOn, fmt } from '../lib/dates'
import { isOpen } from '../lib/status'
import { newId } from '../data/repo'
import { cn } from '../lib/cn'
import { PageHeader } from '../components/layout/PageHeader'
import { Panel } from '../components/ui/Panel'
import { Avatar } from '../components/ui/Avatar'
import { Button, ButtonLink } from '../components/ui/Button'
import { Tabs, tabIds } from '../components/ui/Tabs'
import { StatusPill } from '../components/ui/StatusPill'
import { EmptyState } from '../components/ui/EmptyState'
import { Menu } from '../components/ui/Menu'
import { Textarea } from '../components/ui/Field'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { PatientFormDialog } from '../components/patients/PatientFormDialog'

type TabKey = 'overview' | 'appointments' | 'notes' | 'files'

const fullName = (p: Patient) => `${p.firstName} ${p.lastName}`

export function matchesPatient(p: Patient, q: string): boolean {
  const needle = q.trim().toLowerCase().replace(/^#/, '')
  if (!needle) return true
  const hay = `${p.firstName} ${p.lastName} ${p.code} ${p.email} ${p.phone.replace(/\s/g, '')}`.toLowerCase()
  return needle.split(/\s+/).every((w) => hay.includes(w))
}

export default function PatientsPage() {
  const db = useDb()
  const terms = useTerms()
  const { patientId } = useParams()
  const navigate = useNavigate()
  const wide = useMediaQuery('(min-width: 1024px)')
  const [query, setQuery] = useState('')
  const [form, setForm] = useState<{ open: boolean; patient: Patient | null }>({ open: false, patient: null })

  const sorted = useMemo(
    () =>
      [...db.patients].sort(
        (a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName) || a.code.localeCompare(b.code),
      ),
    [db.patients],
  )
  const list = useMemo(() => sorted.filter((p) => matchesPatient(p, query)), [sorted, query])
  const selected = patientId ? db.patients.find((p) => p.id === patientId) : undefined

  // On wide screens always show someone; on phones the list is its own view.
  useEffect(() => {
    if (wide && !patientId && sorted[0]) navigate(`/patients/${sorted[0].id}`, { replace: true })
  }, [wide, patientId, sorted, navigate])

  const showList = wide || !patientId
  const showDetail = wide || !!patientId

  return (
    <>
      <PageHeader
        title={terms.people}
        subtitle={`Manage ${terms.personLower} records and information.`}
        actions={
          <Button variant="primary" icon={<Plus />} onClick={() => setForm({ open: true, patient: null })}>
            Add {terms.person}
          </Button>
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(280px,340px)_1fr]">
        {showList && (
          <Panel className="flex flex-col overflow-hidden lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)]">
            <div className="p-4 pb-3">
              <div className="relative">
                <label htmlFor="patient-search" className="sr-only">
                  Search {terms.peopleLower}
                </label>
                <input
                  id="patient-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${terms.peopleLower} by name, ID or email...`}
                  className="field pr-9"
                />
                <Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              </div>
              <p className="mt-2 text-xs text-faint" aria-live="polite">
                {list.length === sorted.length
                  ? `${sorted.length} ${terms.peopleLower}`
                  : `${list.length} of ${sorted.length} ${terms.peopleLower}`}
              </p>
            </div>
            {list.length === 0 ? (
              <EmptyState
                className="py-8"
                icon={<SearchX />}
                title={`No ${terms.peopleLower} found`}
                description={`Nobody matches "${query}". Try a surname or a number like P1004.`}
                action={
                  <Button size="sm" onClick={() => setQuery('')}>
                    Clear search
                  </Button>
                }
              />
            ) : (
              <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-3" aria-label={`${terms.people} list`}>
                {list.map((p) => {
                  const active = p.id === patientId
                  return (
                    <li key={p.id}>
                      <Link
                        to={`/patients/${p.id}`}
                        aria-current={active ? 'true' : undefined}
                        className={cn(
                          'flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors',
                          active
                            ? 'border-brand/70 bg-brand/18 shadow-[0_0_0_1px_rgb(123_77_255/0.25),0_10px_24px_-14px_rgb(123_77_255/0.9)]'
                            : 'border-transparent hover:bg-panel-2',
                        )}
                      >
                        <Avatar name={fullName(p)} seed={p.id} active={active} size="md" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-ink">{fullName(p)}</span>
                          <span className="block text-xs text-faint">#{p.code}</span>
                        </span>
                        {active && <Check className="size-4 shrink-0 text-brand-soft" aria-hidden />}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>
        )}

        {showDetail &&
          (selected ? (
            <PatientDetail
              key={selected.id}
              patient={selected}
              onEdit={() => setForm({ open: true, patient: selected })}
              onDeleted={() => navigate('/patients', { replace: true })}
            />
          ) : (
            <Panel>
              <EmptyState
                icon={<UsersRound />}
                title={patientId ? `${terms.person} not found` : `No ${terms.peopleLower} yet`}
                description={
                  patientId
                    ? 'This record may have been deleted.'
                    : `Add your first ${terms.personLower} to start booking appointments.`
                }
                action={
                  patientId ? (
                    <ButtonLink to="/patients" icon={<ArrowLeft />}>
                      Back to list
                    </ButtonLink>
                  ) : (
                    <Button variant="primary" icon={<Plus />} onClick={() => setForm({ open: true, patient: null })}>
                      Add {terms.person}
                    </Button>
                  )
                }
              />
            </Panel>
          ))}
      </div>

      <PatientFormDialog
        open={form.open}
        patient={form.patient}
        onClose={() => setForm((f) => ({ ...f, open: false }))}
        onSaved={(p) => {
          setForm({ open: false, patient: null })
          navigate(`/patients/${p.id}`)
        }}
      />
    </>
  )
}

/* ---------------------------------------------------------------- detail */

function PatientDetail({ patient, onEdit, onDeleted }: { patient: Patient; onEdit: () => void; onDeleted: () => void }) {
  const db = useDb()
  const { mutate } = useData()
  const terms = useTerms()
  const toast = useToast()
  const now = useNow()
  const [tab, setTab] = useState<TabKey>('overview')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const name = fullName(patient)

  const appointments = useMemo(
    () => db.appointments.filter((a) => a.patientId === patient.id).sort((a, b) => a.start.localeCompare(b.start)),
    [db.appointments, patient.id],
  )
  const upcoming = appointments.filter((a) => new Date(a.end) >= now && (isOpen(a.status) || a.status === 'in_progress'))
  const past = appointments.filter((a) => !upcoming.includes(a)).reverse()

  const remove = async () => {
    try {
      await mutate((r) => r.deletePatient(patient.id))
      toast.success(`${terms.person} deleted`, `${name} and their appointments were removed.`)
      onDeleted()
    } catch (e) {
      toast.error('Could not delete', e instanceof Error ? e.message : undefined)
    }
  }

  const prefix = `patient-${patient.id}`
  const ids = tabIds(prefix, tab)

  return (
    <Panel className="min-w-0">
      <div className="flex items-center gap-3 px-4 pt-5 sm:gap-4 sm:px-5">
        <Link
          to="/patients"
          className="-ml-1 flex size-8 items-center justify-center rounded-lg text-muted hover:bg-panel-3 hover:text-ink lg:hidden"
          aria-label={`All ${terms.peopleLower}`}
        >
          <ArrowLeft className="size-4" />
        </Link>
        <Avatar name={name} seed={patient.id} size="lg" active />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-bold tracking-[-0.01em] break-words sm:text-xl">{name}</h2>
          <p className="text-xs text-muted">
            #{patient.code}
            <span className="mx-1.5 text-faint" aria-hidden>
              ·
            </span>
            {ageOn(patient.dateOfBirth, now)} years
            <span className="max-sm:hidden">
              <span className="mx-1.5 text-faint" aria-hidden>
                ·
              </span>
              {terms.person} since {fmt.month(patient.createdAt)}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="sm" icon={<Pencil />} onClick={onEdit} aria-label={`Edit ${name}`}>
            <span className="max-sm:hidden">Edit</span>
          </Button>
          <Menu
            label={`More actions for ${name}`}
            trigger={<MoreHorizontal />}
            items={[
              { label: 'Book appointment', icon: <CalendarPlus />, to: `/appointments/new?patient=${patient.id}` },
              {
                label: 'See all appointments',
                icon: <CalendarDays />,
                to: `/appointments?q=${encodeURIComponent(patient.code)}&range=all`,
              },
              { label: `Delete ${terms.personLower}`, icon: <Trash2 />, danger: true, separated: true, onSelect: () => setConfirmDelete(true) },
            ]}
          />
        </div>
      </div>

      <Tabs
        className="mt-4 gap-4 overflow-x-auto px-4 sm:gap-5 sm:px-5"
        label={`${name} record`}
        idPrefix={prefix}
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'overview', label: 'Overview' },
          { value: 'appointments', label: 'Appointments', count: appointments.length },
          { value: 'notes', label: 'Notes', count: patient.notes.length },
          { value: 'files', label: 'Files', count: patient.files.length },
        ]}
      />

      <div role="tabpanel" id={ids.panel} aria-labelledby={ids.tab} tabIndex={0} className="p-4 focus-visible:outline-none sm:p-5">
        {tab === 'overview' && <Overview patient={patient} appointments={appointments} upcoming={upcoming} now={now} />}
        {tab === 'appointments' && <AppointmentHistory patient={patient} upcoming={upcoming} past={past} />}
        {tab === 'notes' && <Notes patient={patient} />}
        {tab === 'files' && <Files patient={patient} />}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${name}?`}
        confirmLabel={`Delete ${terms.personLower}`}
        cancelLabel="Keep"
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false)
          void remove()
        }}
      >
        <p>
          This permanently removes the record
          {appointments.length > 0 && (
            <>
              {' '}
              and <strong className="text-ink">{appointments.length} appointments</strong>
            </>
          )}
          . Their time slots become free. This cannot be undone.
        </p>
      </ConfirmDialog>
    </Panel>
  )
}

function InfoRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 py-2.5">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-line-soft bg-panel-2 text-muted [&_svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-faint">{label}</dt>
        <dd className="mt-0.5 break-words text-ink">{children}</dd>
      </div>
    </div>
  )
}

function Overview({
  patient,
  appointments,
  upcoming,
  now,
}: {
  patient: Patient
  appointments: Appointment[]
  upcoming: Appointment[]
  now: Date
}) {
  const { serviceById, staffById } = useLookups()
  const next = upcoming[0]
  const seen = appointments.filter((a) => a.status === 'completed')
  const lastVisit = seen[seen.length - 1]
  const count = (s: Appointment['status']) => appointments.filter((a) => a.status === s).length
  const stats = [
    { label: 'Visits', value: seen.length },
    { label: 'Upcoming', value: upcoming.length },
    { label: 'Cancelled', value: count('cancelled') },
    { label: 'No shows', value: count('no_show') },
  ]
  const missing = <span className="text-faint">Not recorded</span>

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_minmax(260px,320px)]">
      <dl className="divide-y divide-line-soft/70">
        <InfoRow icon={<CalendarDays />} label="Date of Birth">
          {fmt.date(`${patient.dateOfBirth}T00:00:00`)} ({ageOn(patient.dateOfBirth, now)} years)
        </InfoRow>
        <InfoRow icon={<Phone />} label="Phone">
          {patient.phone ? (
            <a href={`tel:${patient.phone.replace(/\s/g, '')}`} className="hover:text-brand-soft hover:underline">
              {patient.phone}
            </a>
          ) : (
            missing
          )}
        </InfoRow>
        <InfoRow icon={<Mail />} label="Email">
          {patient.email ? (
            <a href={`mailto:${patient.email}`} className="hover:text-brand-soft hover:underline">
              {patient.email}
            </a>
          ) : (
            missing
          )}
        </InfoRow>
        <InfoRow icon={<MapPin />} label="Address">
          {patient.address || missing}
        </InfoRow>
        <InfoRow icon={<HeartPulse />} label="Medical Notes">
          {patient.medicalNotes || 'No known allergies or conditions'}
        </InfoRow>
      </dl>

      <div className="space-y-3">
        <div className="subpanel p-4">
          <p className="text-xs font-semibold text-muted">Next appointment</p>
          {next ? (
            <Link
              to={`/calendar?date=${fmt.iso(next.start)}&appointment=${next.id}`}
              className="mt-2 block rounded-lg hover:text-brand-soft"
            >
              <p className="flex items-center gap-2 font-semibold text-ink">
                <CalendarClock className="size-4 text-brand-soft" aria-hidden />
                {fmt.dayTime(next.start)}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {serviceById.get(next.serviceId)?.name} with {staffById.get(next.staffId)?.name}
              </p>
              <StatusPill status={next.status} className="mt-2" />
            </Link>
          ) : (
            <p className="mt-2 text-muted">Nothing booked.</p>
          )}
          <ButtonLink
            to={`/appointments/new?patient=${patient.id}`}
            variant="primary"
            size="sm"
            icon={<CalendarPlus />}
            className="mt-3 w-full"
          >
            Book appointment
          </ButtonLink>
        </div>
        <div className="subpanel grid grid-cols-2 gap-px overflow-hidden p-0">
          {stats.map((s) => (
            <div key={s.label} className="bg-panel-2/40 px-4 py-3">
              <p className="text-xl font-bold text-ink">{s.value}</p>
              <p className="text-xs text-muted">{s.label}</p>
            </div>
          ))}
        </div>
        <p className="px-1 text-xs text-faint">
          {lastVisit ? `Last seen ${fmt.date(lastVisit.start)} for ${serviceById.get(lastVisit.serviceId)?.name}.` : 'Not seen yet.'}
        </p>
      </div>
    </div>
  )
}

function AppointmentHistory({ patient, upcoming, past }: { patient: Patient; upcoming: Appointment[]; past: Appointment[] }) {
  const terms = useTerms()
  if (upcoming.length + past.length === 0) {
    return (
      <EmptyState
        icon={<CalendarDays />}
        title="No appointments yet"
        description={`${patient.firstName} has not booked anything.`}
        action={
          <ButtonLink to={`/appointments/new?patient=${patient.id}`} variant="primary" icon={<CalendarPlus />}>
            Book appointment
          </ButtonLink>
        }
      />
    )
  }
  return (
    <div className="space-y-6">
      <AppointmentList title="Upcoming" items={upcoming} empty={`No upcoming appointments for this ${terms.personLower}.`} />
      <AppointmentList title="Past and cancelled" items={past} empty="No past appointments." />
    </div>
  )
}

function AppointmentList({ title, items, empty }: { title: string; items: Appointment[]; empty: string }) {
  const { serviceById, staffById } = useLookups()
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
        {title} <span className="text-faint">({items.length})</span>
      </h3>
      {items.length === 0 ? (
        <p className="text-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line-soft/70 rounded-xl border border-line-soft">
          {items.map((a) => (
            <li key={a.id}>
              <Link
                to={`/calendar?date=${fmt.iso(a.start)}&appointment=${a.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-panel-2/70"
              >
                <span className="w-36 shrink-0">
                  <span className="block font-semibold text-ink">{fmt.dayWithYear(a.start)}</span>
                  <span className="block text-xs text-muted">{fmt.timeRange(a.start, a.end)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body">{serviceById.get(a.serviceId)?.name}</span>
                  <span className="block truncate text-xs text-muted">{staffById.get(a.staffId)?.name}</span>
                </span>
                <StatusPill status={a.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Notes({ patient }: { patient: Patient }) {
  const db = useDb()
  const { mutate } = useData()
  const toast = useToast()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) {
      setError('Write something before adding the note')
      return
    }
    setSaving(true)
    try {
      await mutate((r) => r.addPatientNote(patient.id, { author: db.settings.currentUser, text: text.trim() }))
      setText('')
      setError('')
      toast.success('Note added')
    } catch (err) {
      toast.error('Could not add note', err instanceof Error ? err.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={add} noValidate className="subpanel p-3">
        <label htmlFor="new-note" className="label">
          Add a note
        </label>
        <Textarea
          id="new-note"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            if (error) setError('')
          }}
          placeholder={`Notes are visible to all staff. Signed as ${db.settings.currentUser}.`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'new-note-error' : undefined}
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <p id="new-note-error" className="text-xs text-bad">
            {error}
          </p>
          <Button type="submit" size="sm" variant="primary" icon={<NotebookPen />} disabled={saving}>
            Add note
          </Button>
        </div>
      </form>
      {patient.notes.length === 0 ? (
        <EmptyState icon={<NotebookPen />} title="No notes yet" description="Notes about calls, preferences or follow ups go here." />
      ) : (
        <ol className="space-y-2.5">
          {patient.notes.map((n) => (
            <li key={n.id} className="rounded-xl border border-line-soft px-4 py-3">
              <p className="whitespace-pre-line text-body">{n.text}</p>
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-faint">
                <UserRound className="size-3.5" aria-hidden />
                {n.author}, {fmt.date(n.createdAt)} at {fmt.time(n.createdAt)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

const FILE_ICONS: Record<PatientFile['kind'], ReactNode> = {
  pdf: <FileText />,
  image: <FileImage />,
  doc: <FileType2 />,
}

function fileKind(name: string): PatientFile['kind'] {
  if (/\.(png|jpe?g|gif|webp|heic)$/i.test(name)) return 'image'
  if (/\.pdf$/i.test(name)) return 'pdf'
  return 'doc'
}

function formatSize(kb: number) {
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`
}

function Files({ patient }: { patient: Patient }) {
  const { mutate } = useData()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)

  const save = (files: PatientFile[]) => mutate((r) => r.updatePatient(patient.id, { files }))

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (picked.length === 0) return
    // Demo only: keep the file's name and size, not its contents.
    const added: PatientFile[] = picked.map((f) => ({
      id: newId('file'),
      name: f.name,
      kind: fileKind(f.name),
      sizeKb: Math.max(1, Math.round(f.size / 1024)),
      uploadedAt: new Date().toISOString(),
    }))
    try {
      await save([...added, ...patient.files])
      toast.success(added.length === 1 ? 'File added' : `${added.length} files added`, 'In this demo only the file name and size are kept.')
    } catch (err) {
      toast.error('Could not add file', err instanceof Error ? err.message : undefined)
    }
  }

  const remove = async (file: PatientFile) => {
    const before = patient.files
    await save(before.filter((f) => f.id !== file.id))
    toast.success('File removed', file.name, {
      action: { label: 'Undo', onClick: () => void save(before).then(() => toast.info('File restored')) },
    })
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">Referral letters, results and scans. Demo files are names only.</p>
        <Button size="sm" icon={<Upload />} onClick={() => input.current?.click()}>
          Upload file
        </Button>
        <input ref={input} type="file" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={onPick} />
      </div>
      {patient.files.length === 0 ? (
        <EmptyState icon={<FileText />} title="No files" description="Upload letters, results or images to keep them with this record." />
      ) : (
        <ul className="divide-y divide-line-soft/70 rounded-xl border border-line-soft">
          {patient.files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-4 py-3">
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4',
                  f.kind === 'pdf' && 'bg-st-cancelled/15 text-bad',
                  f.kind === 'image' && 'bg-electric/15 text-[#9db5ff]',
                  f.kind === 'doc' && 'bg-brand/15 text-brand-soft',
                )}
                aria-hidden
              >
                {FILE_ICONS[f.kind]}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{f.name}</p>
                <p className="text-xs text-faint">
                  {f.kind.toUpperCase()}, {formatSize(f.sizeKb)}, added {fmt.date(f.uploadedAt)}
                </p>
              </div>
              <Button size="icon-sm" variant="ghost" aria-label={`Remove ${f.name}`} onClick={() => void remove(f)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
