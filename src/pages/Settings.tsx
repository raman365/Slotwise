import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Building2, Clock3, Database as DatabaseIcon, Download, Languages, RotateCcw, SlidersHorizontal, Upload } from 'lucide-react'
import type { Database, Settings, Terminology } from '../types'
import { useData, useDb } from '../state/DataContext'
import { useToast } from '../state/Toasts'
import { fmt } from '../lib/dates'
import { validateWeekHours, weeklyHours, type WeekHoursErrors } from '../lib/staff'
import { downloadBlob } from '../lib/csv'
import { cn } from '../lib/cn'
import { PageHeader } from '../components/layout/PageHeader'
import { Panel } from '../components/ui/Panel'
import { Button } from '../components/ui/Button'
import { Field, fieldAria, Input } from '../components/ui/Field'
import { Select } from '../components/ui/Select'
import { WeekHoursEditor } from '../components/ui/WeekHoursEditor'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'

const INTERVALS = [5, 10, 15, 20, 30, 60]
const BUFFERS = [0, 5, 10, 15, 20, 30]

function Section({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  const id = `settings-${title.toLowerCase().replace(/\W+/g, '-')}`
  return (
    <Panel aria-labelledby={id} className="p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand/18 text-brand-soft ring-1 ring-brand/30 [&_svg]:size-4">
          {icon}
        </span>
        <div>
          <h2 id={id} className="text-[15px] font-semibold">
            {title}
          </h2>
          <p className="text-xs text-muted">{description}</p>
        </div>
      </div>
      {children}
    </Panel>
  )
}

export default function SettingsPage() {
  const db = useDb()
  const { mutate } = useData()
  const toast = useToast()
  const [draft, setDraft] = useState<Settings>(db.settings)
  const [errors, setErrors] = useState<{ businessName?: string; currentUser?: string }>({})
  const [hourErrors, setHourErrors] = useState<WeekHoursErrors>({})
  const [saving, setSaving] = useState(false)

  // Pick up outside changes (import, reset) when nothing is being edited.
  const saved = JSON.stringify(db.settings)
  const dirty = JSON.stringify(draft) !== saved
  const savedRef = useRef(saved)
  useEffect(() => {
    if (savedRef.current !== saved) {
      savedRef.current = saved
      setDraft(db.settings)
    }
  }, [saved, db.settings])

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const next: typeof errors = {}
    if (!draft.businessName.trim()) next.businessName = 'Enter a business name'
    if (!draft.currentUser.trim()) next.currentUser = 'Enter your name'
    const hErr = validateWeekHours(draft.openingHours)
    setErrors(next)
    setHourErrors(hErr)
    if (Object.keys(next).length || Object.keys(hErr).length) {
      toast.error('Check the highlighted fields', 'Nothing was saved yet.')
      return
    }
    setSaving(true)
    try {
      await mutate((r) =>
        r.updateSettings({ ...draft, businessName: draft.businessName.trim(), currentUser: draft.currentUser.trim() }),
      )
      toast.success('Settings saved')
    } catch (err) {
      toast.error('Could not save settings', err instanceof Error ? err.message : undefined)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader title="Settings" subtitle="Your business details, opening hours and booking rules." />

      <form id="settings-form" onSubmit={save} noValidate className="grid items-start gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <Section icon={<Building2 />} title="Business" description="Shown in the sidebar and on the online booking page.">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Business name" htmlFor="set-business" error={errors.businessName}>
                <Input
                  {...fieldAria('set-business', errors.businessName)}
                  value={draft.businessName}
                  onChange={(e) => set('businessName', e.target.value)}
                />
              </Field>
              <Field label="Your name" htmlFor="set-user" error={errors.currentUser} hint="Signs notes and shows in the top bar.">
                <Input
                  {...fieldAria('set-user', errors.currentUser, true)}
                  value={draft.currentUser}
                  onChange={(e) => set('currentUser', e.target.value)}
                />
              </Field>
            </div>
          </Section>

          <Section
            icon={<Clock3 />}
            title="Opening hours"
            description={`Nobody can be booked outside these hours, whatever their own hours say. ${weeklyHours(draft.openingHours)} hours a week.`}
          >
            <WeekHoursEditor
              value={draft.openingHours}
              onChange={(v) => {
                set('openingHours', v)
                setHourErrors({})
              }}
              errors={hourErrors}
              onLabel="Open"
              idPrefix="set-hours"
              defaultDay={{ start: '08:00', end: '18:00' }}
            />
          </Section>
        </div>

        <div className="space-y-4">
          <Section icon={<SlidersHorizontal />} title="Booking rules" description="How free times are worked out.">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Slot interval" htmlFor="set-interval" hint="Start times are offered on this grid, e.g. 09:00, 09:15.">
                <Select
                  id="set-interval"
                  aria-describedby="set-interval-hint"
                  value={draft.slotIntervalMin}
                  onChange={(e) => set('slotIntervalMin', Number(e.target.value))}
                  className="w-full"
                >
                  {INTERVALS.map((n) => (
                    <option key={n} value={n}>
                      Every {n} minutes
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Default buffer" htmlFor="set-buffer" hint="Used for new services. Each service can set its own.">
                <Select
                  id="set-buffer"
                  aria-describedby="set-buffer-hint"
                  value={draft.defaultBufferMin}
                  onChange={(e) => set('defaultBufferMin', Number(e.target.value))}
                  className="w-full"
                >
                  {BUFFERS.map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? 'No buffer' : `${n} minutes`}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Section>

          <Section icon={<Languages />} title="Terminology" description="What to call the people you book. Applies to every screen.">
            <fieldset>
              <legend className="sr-only">Call them</legend>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ['patients', 'Patients', 'Clinics, dentists, physio'],
                    ['clients', 'Clients', 'Salons, coaching, consulting'],
                  ] as [Terminology, string, string][]
                ).map(([value, label, hint]) => (
                  <label
                    key={value}
                    className={cn(
                      'cursor-pointer rounded-xl border p-3.5 transition-colors',
                      'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-soft',
                      draft.terminology === value
                        ? 'border-brand-soft/80 bg-brand/18'
                        : 'border-line bg-panel-2/60 hover:border-line-strong',
                    )}
                  >
                    <input
                      type="radio"
                      name="terminology"
                      className="sr-only"
                      checked={draft.terminology === value}
                      onChange={() => set('terminology', value)}
                    />
                    <span className="block font-semibold text-ink">{label}</span>
                    <span className="block text-xs text-muted">{hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </Section>

          <DataSection />
        </div>
      </form>

      <div
        className={cn(
          'sticky bottom-3 z-20 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-strong/70 bg-panel-2/95 px-4 py-3 shadow-[var(--shadow-pop)] backdrop-blur transition-opacity',
          dirty ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        aria-hidden={!dirty}
      >
        <p className="text-[13px] text-body">You have unsaved changes.</p>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            tabIndex={dirty ? 0 : -1}
            onClick={() => {
              setDraft(db.settings)
              setErrors({})
              setHourErrors({})
            }}
          >
            Discard
          </Button>
          <Button type="submit" form="settings-form" variant="primary" disabled={saving} tabIndex={dirty ? 0 : -1}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>
    </>
  )
}

function DataSection() {
  const db = useDb()
  const { mutate, repo } = useData()
  const toast = useToast()
  const fileInput = useRef<HTMLInputElement>(null)
  const [pendingImport, setPendingImport] = useState<{ name: string; data: unknown; summary: string } | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [busy, setBusy] = useState(false)

  const counts = useMemo(
    () => `${db.staff.length} staff, ${db.services.length} services, ${db.patients.length} records and ${db.appointments.length} appointments`,
    [db],
  )

  const exportJson = async () => {
    const data = await repo.exportData()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    downloadBlob(`slotwise-export-${fmt.iso(new Date())}.json`, blob)
    toast.success('Export ready', counts)
  }

  const pickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const data = JSON.parse(await file.text()) as Partial<Database>
      const summary =
        Array.isArray(data.appointments) && Array.isArray(data.patients)
          ? `${data.staff?.length ?? 0} staff, ${data.services?.length ?? 0} services, ${data.patients.length} records and ${data.appointments.length} appointments`
          : 'an unknown amount of data'
      setPendingImport({ name: file.name, data, summary })
    } catch {
      toast.error('Could not read that file', 'Choose a .json file exported from Slotwise.')
    }
  }

  const runImport = async () => {
    if (!pendingImport) return
    setBusy(true)
    try {
      await mutate((r) => r.importData(pendingImport.data))
      toast.success('Data imported', pendingImport.summary)
      setPendingImport(null)
    } catch (err) {
      toast.error('Import failed, nothing was changed', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  const runReset = async () => {
    setBusy(true)
    try {
      await mutate((r) => r.resetDemoData())
      toast.success('Demo data restored', 'Fresh appointments around today.')
      setConfirmReset(false)
    } catch (err) {
      toast.error('Could not reset', err instanceof Error ? err.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section icon={<DatabaseIcon />} title="Your data" description="Everything is stored in this browser. Export it to keep a copy or move it.">
      <p className="mb-3 text-xs text-muted">Currently {counts}.</p>
      <div className="flex flex-wrap gap-2">
        <Button icon={<Download />} onClick={() => void exportJson()}>
          Export JSON
        </Button>
        <Button icon={<Upload />} onClick={() => fileInput.current?.click()}>
          Import JSON
        </Button>
        <input ref={fileInput} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden onChange={pickFile} />
        <Button variant="ghost" icon={<RotateCcw />} onClick={() => setConfirmReset(true)} className="text-bad hover:text-bad">
          Reset demo data
        </Button>
      </div>

      <ConfirmDialog
        open={pendingImport !== null}
        title="Replace all data?"
        confirmLabel="Replace everything"
        cancelLabel="Cancel"
        danger
        busy={busy}
        onClose={() => setPendingImport(null)}
        onConfirm={() => void runImport()}
      >
        <p>
          <strong className="text-ink">{pendingImport?.name}</strong> contains {pendingImport?.summary}. It replaces everything in
          this browser. Export first if you want to keep the current data.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmReset}
        title="Reset to demo data?"
        confirmLabel="Reset"
        cancelLabel="Cancel"
        danger
        busy={busy}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => void runReset()}
      >
        <p>All changes are replaced with fresh demo data dated around today. This cannot be undone.</p>
      </ConfirmDialog>
    </Section>
  )
}
