import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  Check,
  Download,
  Globe,
  MoreHorizontal,
  Plus,
  Search,
  SearchX,
  UserRound,
  X,
} from 'lucide-react'
import { fmt } from '../lib/dates'
import type { Appointment, AppointmentStatus } from '../types'
import { APPOINTMENT_STATUSES } from '../types'
import { useData, useDb, useLookups, useTerms } from '../state/DataContext'
import { useToast } from '../state/Toasts'
import { useNow } from '../hooks/useNow'
import { ACTION_LABELS, canTransition, nextStatusesAt, STATUS_META } from '../lib/status'
import { paginate, queryAppointments, type SortDir, type SortKey } from '../lib/appointmentQuery'
import { fromParam, isPreset, toParam, type RangePreset } from '../lib/ranges'
import { toCsv, downloadCsv } from '../lib/csv'
import { cn } from '../lib/cn'
import { PageHeader } from '../components/layout/PageHeader'
import { Panel } from '../components/ui/Panel'
import { Button, ButtonLink } from '../components/ui/Button'
import { Select } from '../components/ui/Select'
import { Checkbox } from '../components/ui/Checkbox'
import { StatusPill } from '../components/ui/StatusPill'
import { Menu, type MenuItem } from '../components/ui/Menu'
import { Pagination } from '../components/ui/Pagination'
import { EmptyState } from '../components/ui/EmptyState'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { DateRangeFilter, resolveRange, describeRange, type RangeValue } from '../components/ui/DateRangeFilter'

const PAGE_SIZE = 10
const PRESETS = ['this_month', 'upcoming', 'today', 'this_week', 'next_7', 'last_30', 'last_month', 'all'] as const
const DEFAULT_PRESET: RangePreset = 'this_month'
const SORT_KEYS: SortKey[] = ['date', 'patient', 'service', 'staff', 'status']

const TILE_DOT: Record<string, string> = {
  mint: 'bg-tile-mint',
  lavender: 'bg-tile-lavender',
  lemon: 'bg-tile-lemon',
  sky: 'bg-tile-sky',
  peach: 'bg-tile-peach',
  rose: 'bg-tile-rose',
}

/** Filters live in the URL so a filtered view can be bookmarked or shared. */
function useTableParams() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status')
  const sort = params.get('sort')
  const preset = params.get('range')
  const value = {
    q: params.get('q') ?? '',
    staffId: params.get('staff') ?? '',
    serviceId: params.get('service') ?? '',
    status: ((APPOINTMENT_STATUSES as readonly string[]).includes(status ?? '') ? status : '') as AppointmentStatus | '',
    range: {
      preset: isPreset(preset, [...PRESETS, 'custom']) ? preset : DEFAULT_PRESET,
      from: fromParam(params.get('from')),
      to: fromParam(params.get('to')),
    } satisfies RangeValue,
    sort: SORT_KEYS.includes(sort as SortKey) ? (sort as SortKey) : 'date',
    dir: (params.get('dir') === 'desc' ? 'desc' : 'asc') as SortDir,
    page: Math.max(1, Number(params.get('page')) || 1),
  }

  /** Merge changes; anything other than a page change goes back to page 1. */
  const update = (patch: Record<string, string | null>, replace = false) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === '') next.delete(k)
          else next.set(k, v)
        }
        if (!('page' in patch)) next.delete('page')
        return next
      },
      { replace },
    )
  }
  return { value, update, setParams }
}

export default function AppointmentsPage() {
  const db = useDb()
  const { mutate } = useData()
  const lookups = useLookups()
  const terms = useTerms()
  const toast = useToast()
  const now = useNow()
  const { value: f, update, setParams } = useTableParams()

  // Search is typed into local state and written to the URL a moment later.
  const [q, setQ] = useState(f.q)
  useEffect(() => setQ(f.q), [f.q])
  useEffect(() => {
    if (q === f.q) return
    const t = setTimeout(() => update({ q: q.trim() || null }, true), 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const range = resolveRange(f.range, now)
  const rangeKey = `${range.start?.getTime()}-${range.end?.getTime()}`
  const rows = useMemo(
    () =>
      queryAppointments(
        db.appointments,
        {
          q: f.q,
          staffId: f.staffId || undefined,
          serviceId: f.serviceId || undefined,
          status: f.status || undefined,
          from: range.start ?? undefined,
          to: range.end ?? undefined,
          sort: f.sort,
          dir: f.dir,
        },
        lookups,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.appointments, lookups, f.q, f.staffId, f.serviceId, f.status, rangeKey, f.sort, f.dir],
  )
  const page = paginate(rows, f.page, PAGE_SIZE)

  // Selection survives paging but resets when the filters change.
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const filterKey = [f.q, f.staffId, f.serviceId, f.status, rangeKey].join('|')
  useEffect(() => setSelected(new Set()), [filterKey])
  const selectedRows = rows.filter((a) => selected.has(a.id))
  const pageIds = page.rows.map((a) => a.id)
  const pageSelected = pageIds.filter((id) => selected.has(id)).length

  const togglePage = () => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (pageSelected === pageIds.length) pageIds.forEach((id) => next.delete(id))
      else pageIds.forEach((id) => next.add(id))
      return next
    })
  }
  const toggleOne = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  /* ------------------------------------------------------------ actions */

  const [busy, setBusy] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState<Appointment[] | null>(null)

  const nameOf = (a: Appointment) => {
    const p = lookups.patientById.get(a.patientId)
    return p ? `${p.firstName} ${p.lastName}` : `Unknown ${terms.personLower}`
  }

  const setStatus = async (items: Appointment[], status: AppointmentStatus) => {
    const eligible = items.filter((a) => canTransition(a.status, status) && a.status !== status)
    const skipped = items.length - eligible.length
    if (eligible.length === 0) {
      toast.info(
        'Nothing to change',
        `${items.length === 1 ? 'This appointment' : 'None of the selected appointments'} can be marked ${STATUS_META[status].label}.`,
      )
      return
    }
    setBusy(true)
    const previous = eligible.map((a) => ({ id: a.id, status: a.status }))
    try {
      await mutate((r) => r.updateAppointments(eligible.map((a) => a.id), { status }))
      const what = eligible.length === 1 && items.length === 1 ? `${nameOf(eligible[0]!)}'s appointment` : `${eligible.length} appointments`
      const verb = status === 'scheduled' ? 'accepted' : STATUS_META[status].label.toLowerCase()
      toast.success(
        `${what.charAt(0).toUpperCase()}${what.slice(1)} ${verb}`,
        skipped ? `${skipped} skipped because their status does not allow it.` : undefined,
        {
          action: {
            label: 'Undo',
            onClick: () => {
              const byStatus = new Map<AppointmentStatus, string[]>()
              previous.forEach((p) => byStatus.set(p.status, [...(byStatus.get(p.status) ?? []), p.id]))
              // One write per original status, in sequence so writes never overlap.
              void mutate(async (r) => {
                for (const [s, ids] of byStatus) await r.updateAppointments(ids, { status: s })
              }).then(() => toast.info('Change undone'))
            },
          },
        },
      )
      setSelected(new Set())
    } catch (e) {
      toast.error('Could not update appointments', e instanceof Error ? e.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  const exportCsv = () => {
    const csv = toCsv(
      ['Reference', terms.person, `${terms.person} number`, 'Service', 'Date', 'Start', 'End', 'Staff', 'Status', 'Source', 'Notes'],
      rows.map((a) => [
        a.id,
        nameOf(a),
        lookups.patientById.get(a.patientId)?.code ?? '',
        lookups.serviceById.get(a.serviceId)?.name ?? '',
        fmt.dateNumeric(a.start),
        fmt.time(a.start),
        fmt.time(a.end),
        lookups.staffById.get(a.staffId)?.name ?? '',
        STATUS_META[a.status].label,
        a.source === 'online' ? 'Online' : 'Clinic',
        a.notes,
      ]),
    )
    downloadCsv(`slotwise-appointments-${range.start ? toParam(range.start) : 'all'}.csv`, csv)
    toast.success('Export ready', `${rows.length} appointments saved as CSV.`)
  }

  const rowMenu = (a: Appointment): MenuItem[] => {
    const items: MenuItem[] = [
      { label: 'Open in calendar', icon: <CalendarDays />, to: `/calendar?date=${fmt.iso(a.start)}&appointment=${a.id}` },
      { label: `View ${terms.personLower} record`, icon: <UserRound />, to: `/patients/${a.patientId}` },
    ]
    nextStatusesAt(a, now).forEach((s, i) => {
      items.push({
        label: ACTION_LABELS[s] ?? STATUS_META[s].label,
        icon: s === 'cancelled' ? <X /> : <Check />,
        danger: s === 'cancelled',
        separated: i === 0,
        onSelect: () => (s === 'cancelled' ? setConfirmCancel([a]) : void setStatus([a], s)),
      })
    })
    return items
  }

  /* ------------------------------------------------------------ render */

  const filtersActive =
    f.q || f.staffId || f.serviceId || f.status || f.range.preset !== DEFAULT_PRESET || f.sort !== 'date' || f.dir !== 'asc'
  const clearFilters = () => {
    setQ('')
    setParams(new URLSearchParams())
  }
  const sortBy = (key: SortKey) => {
    if (f.sort === key) update({ dir: f.dir === 'asc' ? 'desc' : null })
    else update({ sort: key === 'date' ? null : key, dir: null })
  }
  const cancellable = selectedRows.filter((a) => canTransition(a.status, 'cancelled') && a.status !== 'cancelled')

  return (
    <>
      <PageHeader
        title="Appointment Management"
        subtitle="View, search and manage all appointments."
        actions={
          <>
            <Button icon={<Download />} onClick={exportCsv} disabled={rows.length === 0}>
              Export CSV
            </Button>
            <ButtonLink to="/appointments/new" variant="primary" icon={<Plus />}>
              New Appointment
            </ButtonLink>
          </>
        }
      />

      <Panel className="pb-4">
        <div className="flex flex-wrap items-center gap-2.5 px-4 pt-4 sm:px-5">
          <div className="relative min-w-[min(100%,16rem)] flex-[1_1_18rem]">
            <label htmlFor="appt-search" className="sr-only">
              Search appointments
            </label>
            <input
              id="appt-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Search appointments, ${terms.peopleLower} or services...`}
              className="field pr-9"
            />
            <Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          </div>
          <Select
            aria-label="Staff"
            value={f.staffId}
            onChange={(e) => update({ staff: e.target.value || null })}
            className="flex-[1_1_9rem] sm:flex-none [&_select]:sm:w-40"
          >
            <option value="">All Staff</option>
            {db.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Service"
            value={f.serviceId}
            onChange={(e) => update({ service: e.target.value || null })}
            className="flex-[1_1_9rem] sm:flex-none [&_select]:sm:w-40"
          >
            <option value="">All Services</option>
            {db.services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Status"
            value={f.status}
            onChange={(e) => update({ status: e.target.value || null })}
            className="flex-[1_1_9rem] sm:flex-none [&_select]:sm:w-36"
          >
            <option value="">All Status</option>
            {APPOINTMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </Select>
          <DateRangeFilter
            value={f.range}
            presets={[...PRESETS]}
            now={now}
            align="right"
            className="flex-[1_1_12rem] sm:flex-none sm:w-52"
            onChange={(v) =>
              update({
                range: v.preset === DEFAULT_PRESET ? null : v.preset,
                from: v.preset === 'custom' && v.from ? toParam(v.from) : null,
                to: v.preset === 'custom' && v.to ? toParam(v.to) : null,
              })
            }
          />
          {filtersActive && (
            <Button variant="ghost" size="sm" icon={<X />} onClick={clearFilters}>
              Clear
            </Button>
          )}
        </div>

        <div aria-live="polite" className="px-4 sm:px-5">
          {selected.size > 0 && (
            <div className="mt-3 flex animate-fade-in flex-wrap items-center gap-2 rounded-xl border border-brand/50 bg-brand/12 px-3 py-2">
              <p className="mr-auto text-[13px] font-semibold text-ink">
                {selected.size} selected
                {selectedRows.length < selected.size && (
                  <span className="ml-1 font-normal text-muted">({selected.size - selectedRows.length} hidden by filters)</span>
                )}
              </p>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} disabled={busy}>
                Clear selection
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<X />}
                disabled={busy || cancellable.length === 0}
                onClick={() => setConfirmCancel(selectedRows)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={<Check />}
                disabled={busy}
                onClick={() => void setStatus(selectedRows, 'confirmed')}
              >
                Confirm
              </Button>
            </div>
          )}
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon={<SearchX />}
            title="No appointments match"
            description={`Nothing found for ${describeRange(range).toLowerCase() === 'all dates' ? 'any date' : describeRange(range)} with these filters.`}
            action={
              filtersActive ? (
                <Button onClick={clearFilters} icon={<X />}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Table on tablets and up */}
            <div className="mt-3 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left">
                <caption className="sr-only">
                  Appointments, {describeRange(range)}, sorted by {f.sort} {f.dir === 'asc' ? 'ascending' : 'descending'}
                </caption>
                <thead>
                  <tr className="text-xs text-muted [&>th]:border-b [&>th]:border-line-soft [&>th]:py-2.5 [&>th]:font-semibold">
                    <th scope="col" className="w-12 pl-5">
                      <Checkbox
                        aria-label="Select all on this page"
                        checked={pageSelected > 0 && pageSelected === pageIds.length}
                        indeterminate={pageSelected > 0 && pageSelected < pageIds.length}
                        onChange={togglePage}
                      />
                    </th>
                    <SortHeader label={terms.person} k="patient" f={f} onSort={sortBy} />
                    <SortHeader label="Service" k="service" f={f} onSort={sortBy} />
                    <SortHeader label="Date & Time" k="date" f={f} onSort={sortBy} />
                    <SortHeader label="Staff" k="staff" f={f} onSort={sortBy} />
                    <SortHeader label="Status" k="status" f={f} onSort={sortBy} />
                    <th scope="col" className="w-14 pr-4">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {page.rows.map((a) => {
                    const p = lookups.patientById.get(a.patientId)
                    const s = lookups.serviceById.get(a.serviceId)
                    const isSel = selected.has(a.id)
                    const name = nameOf(a)
                    return (
                      <tr
                        key={a.id}
                        className={cn(
                          'group [&>td]:border-b [&>td]:border-line-soft/70 [&>td]:py-2.5',
                          isSel ? 'bg-brand/10' : 'hover:bg-panel-2/70',
                        )}
                      >
                        <td className="pl-5">
                          <Checkbox aria-label={`Select ${name}, ${fmt.dayTime(a.start)}`} checked={isSel} onChange={() => toggleOne(a.id)} />
                        </td>
                        <td className="pr-3">
                          <Link to={`/patients/${a.patientId}`} className="font-semibold text-ink hover:text-brand-soft hover:underline">
                            {name}
                          </Link>
                          <p className="flex items-center gap-1.5 text-xs text-faint">
                            #{p?.code}
                            {a.source === 'online' && (
                              <span title="Booked online" className="inline-flex items-center gap-1 text-brand-soft">
                                <Globe className="size-3" aria-hidden />
                                <span className="sr-only">Booked online</span>
                              </span>
                            )}
                          </p>
                        </td>
                        <td className="pr-3 text-body">
                          <span className="flex items-center gap-2">
                            <span aria-hidden className={cn('size-2 shrink-0 rounded-full', TILE_DOT[s?.color ?? 'lavender'])} />
                            {s?.name}
                          </span>
                        </td>
                        <td className="pr-3">
                          <Link
                            to={`/calendar?date=${fmt.iso(a.start)}&appointment=${a.id}`}
                            className="flex items-center gap-2.5 rounded-md hover:text-brand-soft"
                            title="Open in calendar"
                          >
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line-soft bg-panel-2 text-muted">
                              <CalendarDays className="size-4" aria-hidden />
                            </span>
                            <span>
                              <span className="block text-ink">{fmt.dayShort(a.start)}</span>
                              <span className="block text-xs text-muted">{fmt.timeRange(a.start, a.end)}</span>
                            </span>
                          </Link>
                        </td>
                        <td className="pr-3 text-body">{lookups.staffById.get(a.staffId)?.name}</td>
                        <td className="pr-3">
                          <StatusPill status={a.status} />
                        </td>
                        <td className="pr-4 text-right">
                          <Menu label={`Actions for ${name}, ${fmt.dayTime(a.start)}`} trigger={<MoreHorizontal />} items={rowMenu(a)} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Cards on phones */}
            <div className="mt-3 flex items-center gap-3 px-4 md:hidden">
              <Checkbox
                aria-label="Select all on this page"
                checked={pageSelected > 0 && pageSelected === pageIds.length}
                indeterminate={pageSelected > 0 && pageSelected < pageIds.length}
                onChange={togglePage}
              />
              <span className="text-xs text-muted">Select page</span>
              <Select
                aria-label="Sort by"
                value={`${f.sort}:${f.dir}`}
                onChange={(e) => {
                  const [k, d] = e.target.value.split(':')
                  update({ sort: k === 'date' ? null : (k ?? null), dir: d === 'desc' ? 'desc' : null })
                }}
                className="ml-auto [&_select]:h-8 [&_select]:text-xs"
              >
                <option value="date:asc">Date, earliest first</option>
                <option value="date:desc">Date, latest first</option>
                <option value="patient:asc">{terms.person}, A to Z</option>
                <option value="status:asc">Status</option>
              </Select>
            </div>
            <ul className="mt-2 divide-y divide-line-soft border-y border-line-soft md:hidden">
              {page.rows.map((a) => {
                const isSel = selected.has(a.id)
                const name = nameOf(a)
                return (
                  <li key={a.id} className={cn('flex gap-3 px-4 py-3', isSel && 'bg-brand/10')}>
                    <Checkbox
                      className="mt-0.5"
                      aria-label={`Select ${name}, ${fmt.dayTime(a.start)}`}
                      checked={isSel}
                      onChange={() => toggleOne(a.id)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link to={`/patients/${a.patientId}`} className="truncate font-semibold text-ink hover:underline">
                          {name}
                        </Link>
                        <StatusPill status={a.status} />
                      </div>
                      <p className="truncate text-xs text-muted">
                        {lookups.serviceById.get(a.serviceId)?.name} with {lookups.staffById.get(a.staffId)?.name}
                      </p>
                      <Link
                        to={`/calendar?date=${fmt.iso(a.start)}&appointment=${a.id}`}
                        className="mt-1 inline-flex items-center gap-1.5 text-xs text-body hover:text-brand-soft"
                      >
                        <CalendarDays className="size-3.5 text-muted" aria-hidden />
                        {fmt.dayShort(a.start)}, {fmt.timeRange(a.start, a.end)}
                      </Link>
                    </div>
                    <Menu label={`Actions for ${name}, ${fmt.dayTime(a.start)}`} trigger={<MoreHorizontal />} items={rowMenu(a)} />
                  </li>
                )
              })}
            </ul>

            <div className="mt-4 px-4 sm:px-5">
              <Pagination
                page={page.page}
                pageSize={PAGE_SIZE}
                total={rows.length}
                onChange={(n) => {
                  update({ page: n === 1 ? null : String(n) })
                  window.scrollTo({ top: 0 })
                }}
              />
            </div>
          </>
        )}
      </Panel>

      <CancelDialog
        items={confirmCancel}
        nameOf={nameOf}
        busy={busy}
        onClose={() => setConfirmCancel(null)}
        onConfirm={async (items) => {
          await setStatus(items, 'cancelled')
          setConfirmCancel(null)
        }}
      />
    </>
  )
}

function SortHeader({
  label,
  k,
  f,
  onSort,
}: {
  label: string
  k: SortKey
  f: { sort: SortKey; dir: SortDir }
  onSort: (k: SortKey) => void
}) {
  const active = f.sort === k
  const Icon = !active ? ArrowUpDown : f.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <th scope="col" className="pr-3" aria-sort={active ? (f.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn('-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-0.5 hover:text-ink', active && 'text-ink')}
      >
        {label}
        <Icon className={cn('size-3.5', !active && 'opacity-50')} aria-hidden />
      </button>
    </th>
  )
}

function CancelDialog({
  items,
  nameOf,
  busy,
  onClose,
  onConfirm,
}: {
  items: Appointment[] | null
  nameOf: (a: Appointment) => string
  busy: boolean
  onClose: () => void
  onConfirm: (items: Appointment[]) => Promise<void>
}) {
  // Keep the last list while the dialog animates closed.
  const last = useRef<Appointment[]>([])
  if (items) last.current = items
  const list = items ?? last.current
  const cancellable = list.filter((a) => canTransition(a.status, 'cancelled') && a.status !== 'cancelled')
  const skipped = list.length - cancellable.length
  const one = cancellable.length === 1 ? cancellable[0] : undefined

  let body: ReactNode
  if (one) {
    body = (
      <>
        <strong className="text-ink">{nameOf(one)}</strong> on {fmt.dayTime(one.start)} will be cancelled and the time freed up for
        other bookings.
      </>
    )
  } else {
    body = <>{cancellable.length} appointments will be cancelled and their times freed up for other bookings.</>
  }

  return (
    <ConfirmDialog
      open={items !== null}
      title={one ? 'Cancel this appointment?' : `Cancel ${cancellable.length} appointments?`}
      confirmLabel={one ? 'Cancel appointment' : `Cancel ${cancellable.length}`}
      cancelLabel="Keep"
      danger
      busy={busy}
      onClose={onClose}
      onConfirm={() => void onConfirm(cancellable)}
    >
      <p>{body}</p>
      {skipped > 0 && (
        <p className="mt-2 text-xs text-muted">
          {skipped} selected {skipped === 1 ? 'appointment is' : 'appointments are'} already finished or cancelled and will be left as
          they are.
        </p>
      )}
    </ConfirmDialog>
  )
}
