import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { addDays, endOfDay, isSameDay, startOfDay, subDays } from 'date-fns'
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Check,
  Clock3,
  Gauge,
  Globe,
  Inbox,
  Plus,
  Sunrise,
} from 'lucide-react'
import type { Appointment, Staff } from '../types'
import { useData, useDb, useLookups, useTerms } from '../state/DataContext'
import { useToast } from '../state/Toasts'
import { useNow } from '../hooks/useNow'
import { fmt, greeting, weekBounds } from '../lib/dates'
import { isOpen } from '../lib/status'
import { getWorkingWindow, isBlocking } from '../lib/scheduling'
import { availableMinutes, bookedMinutes, utilisation } from '../lib/reports'
import { cn } from '../lib/cn'
import { PageHeader } from '../components/layout/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { Button, ButtonLink } from '../components/ui/Button'
import { StatusPill } from '../components/ui/StatusPill'
import { Avatar } from '../components/ui/Avatar'
import { EmptyState } from '../components/ui/EmptyState'
import { ServiceIcon } from '../components/ui/ServiceIcon'

const TILE_BAR: Record<string, string> = {
  mint: 'bg-tile-mint',
  lavender: 'bg-tile-lavender',
  lemon: 'bg-tile-lemon',
  sky: 'bg-tile-sky',
  peach: 'bg-tile-peach',
  rose: 'bg-tile-rose',
}

function calendarLink(a: Appointment) {
  return `/calendar?date=${fmt.iso(a.start)}&appointment=${a.id}`
}

export default function DashboardPage() {
  const db = useDb()
  const now = useNow()
  const firstName = db.settings.currentUser.split(' ')[0]

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`${greeting(now)}, ${firstName}. ${fmt.dayFull(now)}.`}
        actions={
          <>
            <ButtonLink to="/calendar" variant="secondary" icon={<CalendarDays />}>
              Open calendar
            </ButtonLink>
            <ButtonLink to="/appointments/new" variant="primary" icon={<Plus />}>
              New Appointment
            </ButtonLink>
          </>
        }
      />
      <div className="space-y-4">
        <KpiRow now={now} />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <TodayAgenda now={now} />
          <div className="space-y-4">
            <ApprovalQueue now={now} />
            <StaffToday now={now} />
          </div>
        </div>
        <ComingUp now={now} />
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ KPIs */

interface StatCardProps {
  icon: ReactNode
  tone: 'violet' | 'blue' | 'amber' | 'green'
  label: string
  value: ReactNode
  foot: ReactNode
  to?: string
}

const TONES = {
  violet: 'bg-brand/18 text-brand-soft ring-brand/30',
  blue: 'bg-electric/18 text-[#9db5ff] ring-electric/30',
  amber: 'bg-st-pending/15 text-st-pending ring-st-pending/30',
  green: 'bg-st-confirmed/15 text-good ring-st-confirmed/30',
}

function StatCard({ icon, tone, label, value, foot, to }: StatCardProps) {
  const body = (
    <>
      <span className={cn('flex size-8 items-center justify-center rounded-lg ring-1 [&_svg]:size-4', TONES[tone])}>
        {icon}
      </span>
      <p className="mt-3 text-xs font-medium text-muted">{label}</p>
      <p className="mt-0.5 text-[28px] leading-none font-bold tracking-[-0.02em] text-ink">{value}</p>
      <div className="mt-2.5 text-xs text-muted">{foot}</div>
    </>
  )
  return to ? (
    <Link to={to} className="panel block p-4 transition-colors hover:border-line-strong">
      {body}
    </Link>
  ) : (
    <div className="panel p-4">{body}</div>
  )
}

function Delta({ value, suffix, invert = false }: { value: number; suffix: string; invert?: boolean }) {
  const good = invert ? value < 0 : value > 0
  if (value === 0) return <span className="text-muted">No change {suffix}</span>
  const Icon = value > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold',
          good ? 'bg-st-confirmed/15 text-good' : 'bg-st-cancelled/15 text-bad',
        )}
      >
        <Icon className="size-3" aria-hidden />
        {value > 0 ? '+' : ''}
        {value}
      </span>
      <span>{suffix}</span>
    </span>
  )
}

function KpiRow({ now }: { now: Date }) {
  const db = useDb()
  const { staffById } = useLookups()

  const k = useMemo(() => {
    const live = (a: Appointment) => isBlocking(a.status)
    const onDay = (d: Date) => db.appointments.filter((a) => live(a) && isSameDay(new Date(a.start), d))
    const today = onDay(now)
    const sameDayLastWeek = onDay(subDays(now, 7))
    const remaining = today
      .filter((a) => new Date(a.start) > now && isOpen(a.status))
      .sort((a, b) => a.start.localeCompare(b.start))
    const pending = db.appointments.filter((a) => a.status === 'pending' && new Date(a.start) > now)
    const week = weekBounds(now)
    const lastWeek = weekBounds(subDays(now, 7))
    const util = utilisation(db.appointments, db.staff, week, db.settings.openingHours)
    const utilPrev = utilisation(db.appointments, db.staff, lastWeek, db.settings.openingHours)
    return { today, sameDayLastWeek, remaining, pending, util, utilPrev }
  }, [db, now])

  const next = k.remaining[0]
  const weekdayName = fmt.dayLong(now).split(' ')[0]

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard
        icon={<CalendarDays />}
        tone="violet"
        label="Appointments today"
        value={k.today.length}
        foot={<Delta value={k.today.length - k.sameDayLastWeek.length} suffix={`vs last ${weekdayName}`} />}
        to="/calendar"
      />
      <StatCard
        icon={<Clock3 />}
        tone="blue"
        label="Still to see today"
        value={k.remaining.length}
        foot={
          next ? (
            <span>
              Next at <span className="font-semibold text-ink">{fmt.time(next.start)}</span> with{' '}
              {staffById.get(next.staffId)?.name}
            </span>
          ) : (
            <span>Nothing else booked today</span>
          )
        }
      />
      <StatCard
        icon={<Globe />}
        tone="amber"
        label="Online requests"
        value={k.pending.length}
        foot={k.pending.length ? 'Waiting for approval' : 'All caught up'}
        to="/appointments?status=pending&range=upcoming"
      />
      <StatCard
        icon={<Gauge />}
        tone="green"
        label="Utilisation this week"
        value={`${Math.round(k.util * 100)}%`}
        foot={<Delta value={Math.round((k.util - k.utilPrev) * 100)} suffix="pp vs last week" />}
        to="/reports"
      />
    </div>
  )
}

/* ---------------------------------------------------------- Today agenda */

function TodayAgenda({ now }: { now: Date }) {
  const db = useDb()
  const terms = useTerms()
  const { patientById, serviceById, staffById } = useLookups()
  const [showCancelled, setShowCancelled] = useState(false)

  const all = useMemo(
    () =>
      db.appointments
        .filter((a) => isSameDay(new Date(a.start), now))
        .sort((a, b) => a.start.localeCompare(b.start) || a.staffId.localeCompare(b.staffId)),
    [db.appointments, now],
  )
  const cancelledCount = all.filter((a) => a.status === 'cancelled').length
  const items = showCancelled ? all : all.filter((a) => a.status !== 'cancelled')
  const nowIndex = items.findIndex((a) => new Date(a.end) > now)

  return (
    <Panel aria-labelledby="today-title" className="flex flex-col">
      <PanelHeader
        id="today-title"
        title="Today's schedule"
        subtitle={`${items.length} ${items.length === 1 ? 'appointment' : 'appointments'} across ${new Set(items.map((a) => a.staffId)).size} staff`}
        actions={
          cancelledCount > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setShowCancelled((v) => !v)} aria-pressed={showCancelled}>
              {showCancelled ? 'Hide' : 'Show'} {cancelledCount} cancelled
            </Button>
          )
        }
      />
      {items.length === 0 ? (
        <EmptyState
          icon={<Sunrise />}
          title="Nothing booked today"
          description={`When ${terms.peopleLower} book in for today they will be listed here in time order.`}
          action={
            <ButtonLink to="/appointments/new" variant="primary" size="sm" icon={<Plus />}>
              New Appointment
            </ButtonLink>
          }
        />
      ) : (
        <ol className="mt-3 flex-1 px-3 pb-3">
          {items.map((a, i) => {
            const patient = patientById.get(a.patientId)
            const service = serviceById.get(a.serviceId)
            const staff = staffById.get(a.staffId)
            const past = new Date(a.end) <= now
            const current = new Date(a.start) <= now && new Date(a.end) > now
            return (
              <li key={a.id}>
                {i === nowIndex && <NowMarker now={now} />}
                <Link
                  to={calendarLink(a)}
                  className={cn(
                    'group grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-panel-3/60',
                    current && 'bg-electric/10 ring-1 ring-electric/40',
                  )}
                >
                  <span className={cn('text-[13px] font-semibold', past ? 'text-muted' : 'text-ink')}>
                    {fmt.time(a.start)}
                  </span>
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden
                      className={cn(
                        'h-9 w-1 shrink-0 rounded-full',
                        TILE_BAR[service?.color ?? 'lavender'],
                        past && 'opacity-40',
                      )}
                    />
                    <span className="min-w-0">
                      <span
                        className={cn(
                          'block truncate font-semibold',
                          past ? 'text-body' : 'text-ink',
                          a.status === 'cancelled' && 'line-through decoration-muted',
                        )}
                      >
                        {patient ? `${patient.firstName} ${patient.lastName}` : `Unknown ${terms.personLower}`}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {service?.name}, {staff?.name}, until {fmt.time(a.end)}
                      </span>
                    </span>
                  </span>
                  <StatusPill status={a.status} />
                </Link>
              </li>
            )
          })}
          {nowIndex === -1 && <NowMarker now={now} />}
        </ol>
      )}
    </Panel>
  )
}

function NowMarker({ now }: { now: Date }) {
  return (
    <div className="my-1 flex items-center gap-2 px-2" aria-label={`Current time ${fmt.time(now)}`}>
      <span className="rounded-md bg-brand px-1.5 py-0.5 text-[11px] font-semibold text-white">{fmt.time(now)}</span>
      <span className="relative h-px flex-1 border-t border-dashed border-brand-soft/80">
        <span className="absolute -top-[3.5px] left-0 size-1.5 rounded-full bg-brand-soft" />
      </span>
    </div>
  )
}

/* ------------------------------------------------------- Approval queue */

function ApprovalQueue({ now }: { now: Date }) {
  const db = useDb()
  const terms = useTerms()
  const { mutate } = useData()
  const toast = useToast()
  const { patientById, serviceById, staffById } = useLookups()
  const [busy, setBusy] = useState<string | null>(null)

  const pending = useMemo(
    () =>
      db.appointments
        .filter((a) => a.status === 'pending' && new Date(a.start) > now)
        .sort((a, b) => a.start.localeCompare(b.start)),
    [db.appointments, now],
  )

  const decide = async (a: Appointment, accept: boolean) => {
    setBusy(a.id)
    const patient = patientById.get(a.patientId)
    const who = patient ? `${patient.firstName} ${patient.lastName}` : `The ${terms.personLower}`
    try {
      await mutate((r) => r.updateAppointment(a.id, { status: accept ? 'confirmed' : 'cancelled' }))
      if (accept) toast.success('Appointment confirmed', `${who}, ${fmt.dayTime(a.start)}.`)
      else toast.info('Request declined', `${who}'s slot on ${fmt.dayTime(a.start)} is free again.`)
    } catch (e) {
      toast.error('Could not update the request', e instanceof Error ? e.message : undefined)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Panel aria-labelledby="queue-title">
      <PanelHeader
        id="queue-title"
        title="Waiting for approval"
        subtitle="Online bookings to confirm or decline"
        actions={
          pending.length > 3 && (
            <ButtonLink to="/appointments?status=pending&range=upcoming" size="sm" variant="ghost">
              View all {pending.length}
            </ButtonLink>
          )
        }
      />
      {pending.length === 0 ? (
        <EmptyState
          className="py-8"
          icon={<Inbox />}
          title="No requests waiting"
          description="New online bookings show up here for you to confirm."
        />
      ) : (
        <ul className="mt-2 divide-y divide-line-soft px-5 pb-2">
          {pending.slice(0, 3).map((a) => {
            const p = patientById.get(a.patientId)
            const s = serviceById.get(a.serviceId)
            const name = p ? `${p.firstName} ${p.lastName}` : `Unknown ${terms.personLower}`
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                <Avatar name={name} seed={a.patientId} />
                <div className="min-w-[11rem] flex-1">
                  <p className="truncate font-semibold text-ink">{name}</p>
                  <p className="truncate text-xs text-muted">{s?.name}</p>
                  <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-body">
                    <CalendarClock className="size-3.5 shrink-0 text-muted" aria-hidden />
                    <span className="truncate">
                      {fmt.dayTime(a.start)}, {staffById.get(a.staffId)?.name}
                    </span>
                  </p>
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy === a.id}
                    onClick={() => void decide(a, false)}
                    aria-label={`Decline ${name}, ${fmt.dayTime(a.start)}`}
                  >
                    Decline
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<Check />}
                    disabled={busy === a.id}
                    onClick={() => void decide(a, true)}
                    aria-label={`Confirm ${name}, ${fmt.dayTime(a.start)}`}
                  >
                    Confirm
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

/* ----------------------------------------------------------- Staff today */

function StaffToday({ now }: { now: Date }) {
  const db = useDb()
  const range = useMemo(() => ({ start: startOfDay(now), end: endOfDay(now) }), [now])

  const rows = useMemo(() => {
    const working: { staff: Staff; window: { start: Date; end: Date }; pct: number; count: number }[] = []
    const off: Staff[] = []
    for (const s of db.staff.filter((x) => x.active)) {
      const window = getWorkingWindow(s, now, db.settings.openingHours)
      if (!window) {
        off.push(s)
        continue
      }
      const available = availableMinutes([s], range, db.settings.openingHours)
      const booked = bookedMinutes(db.appointments, [s], range)
      const count = db.appointments.filter(
        (a) => a.staffId === s.id && isBlocking(a.status) && isSameDay(new Date(a.start), now),
      ).length
      working.push({ staff: s, window, pct: available ? Math.min(1, booked / available) : 0, count })
    }
    return { working, off }
  }, [db, now, range])

  return (
    <Panel aria-labelledby="staff-today-title">
      <PanelHeader
        id="staff-today-title"
        title="Staff on today"
        subtitle="Share of each person's hours that is booked"
      />
      <ul className="mt-3 space-y-3.5 px-5 pb-5">
        {rows.working.map(({ staff, window, pct, count }) => (
          <li key={staff.id} className="flex items-center gap-3">
            <Avatar name={staff.name} seed={staff.id} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="truncate font-semibold text-ink">{staff.name}</p>
                <p className="shrink-0 text-xs font-semibold text-ink">{Math.round(pct * 100)}%</p>
              </div>
              <div
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-night-2"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(pct * 100)}
                aria-label={`${staff.name} booked`}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-brand to-electric"
                  style={{ width: `${Math.max(2, pct * 100)}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-muted">
                {fmt.timeRange(window.start, window.end)}, {count} {count === 1 ? 'appointment' : 'appointments'}
              </p>
            </div>
          </li>
        ))}
        {rows.working.length === 0 && <li className="text-muted">Nobody is working today.</li>}
      </ul>
      {rows.off.length > 0 && (
        <p className="border-t border-line-soft px-5 py-3 text-xs text-muted">
          Off today: {rows.off.map((s) => s.name).join(', ')}
        </p>
      )}
    </Panel>
  )
}

/* ------------------------------------------------------------ Coming up */

function ComingUp({ now }: { now: Date }) {
  const db = useDb()
  const terms = useTerms()
  const { patientById, serviceById, staffById } = useLookups()
  const tomorrow = startOfDay(addDays(now, 1))

  const rows = useMemo(
    () =>
      db.appointments
        .filter((a) => new Date(a.start) >= tomorrow && a.status !== 'cancelled')
        .sort((a, b) => a.start.localeCompare(b.start))
        .slice(0, 6),
    [db.appointments, tomorrow],
  )

  return (
    <Panel aria-labelledby="coming-title">
      <PanelHeader
        id="coming-title"
        title="Coming up"
        subtitle="The next appointments after today"
        actions={
          <ButtonLink to="/appointments" size="sm" variant="secondary">
            View all appointments
          </ButtonLink>
        }
      />
      {rows.length === 0 ? (
        <EmptyState icon={<CalendarRange />} title="Nothing booked after today" />
      ) : (
        <div className="mt-3 overflow-x-auto px-2 pb-2">
          <table className="w-full min-w-[720px] text-left">
            <thead>
              <tr className="text-xs text-muted">
                <th scope="col" className="px-3 py-2 font-medium">
                  {terms.person}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Service
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Date and time
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Staff
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft border-t border-line-soft">
              {rows.map((a) => {
                const p = patientById.get(a.patientId)
                const s = serviceById.get(a.serviceId)
                const name = p ? `${p.firstName} ${p.lastName}` : 'Unknown'
                return (
                  <tr key={a.id} className="hover:bg-panel-3/40">
                    <td className="px-3 py-2.5">
                      <Link to={calendarLink(a)} className="flex items-center gap-2.5 rounded-md">
                        <Avatar name={name} seed={a.patientId} size="xs" />
                        <span>
                          <span className="block font-semibold text-ink">{name}</span>
                          <span className="block text-[11px] text-muted">#{p?.code}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="flex items-center gap-2 text-body">
                        {s && <ServiceIcon icon={s.icon} className="size-3.5 text-muted" />}
                        {s?.name}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="flex items-center gap-2">
                        <CalendarDays className="size-3.5 text-muted" aria-hidden />
                        <span>
                          <span className="block text-ink">{fmt.dayShort(a.start)}</span>
                          <span className="block text-[11px] text-muted">{fmt.timeRange(a.start, a.end)}</span>
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-body">{staffById.get(a.staffId)?.name}</td>
                    <td className="px-3 py-2.5">
                      <StatusPill status={a.status} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}
