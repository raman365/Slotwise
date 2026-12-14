import { useCallback, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import {
  addDays,
  addMinutes,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  endOfWeek,
  getISODay,
  isSameDay,
  isToday,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type Over,
} from '@dnd-kit/core'
import { CalendarOff, ChevronLeft, ChevronRight, Download, Plus } from 'lucide-react'
import type { Appointment, ID, Weekday } from '../types'
import { useData, useDb, useLookups, useTerms } from '../state/DataContext'
import { useToast } from '../state/Toasts'
import { useNow } from '../hooks/useNow'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { usePersistentState } from '../hooks/usePersistentState'
import { useBookingCheck } from '../hooks/useBookingCheck'
import { fmt, formatDateRange, minutesOfDay, minutesToTime, timeToMinutes, WEEK_OPTIONS, weekBounds, atMinutes } from '../lib/dates'
import { snapMinutes, visibleHours } from '../lib/calendarLayout'
import { getWorkingWindow, isBlocking } from '../lib/scheduling'
import { STATUS_META } from '../lib/status'
import { downloadCsv, toCsv } from '../lib/csv'
import { cn } from '../lib/cn'
import { PageHeader } from '../components/layout/PageHeader'
import { Panel } from '../components/ui/Panel'
import { Button, ButtonLink } from '../components/ui/Button'
import { Segmented } from '../components/ui/Segmented'
import { Avatar } from '../components/ui/Avatar'
import { Dialog } from '../components/ui/Dialog'
import { EmptyState } from '../components/ui/EmptyState'
import { MiniCalendar } from '../components/calendar/MiniCalendar'
import { StaffFilter } from '../components/calendar/StaffFilter'
import { activeFilterCount, DEFAULT_FILTERS, FilterMenu, type CalendarFilters } from '../components/calendar/FilterMenu'
import { TimeGrid, type Ghost, type GridColumn } from '../components/calendar/TimeGrid'
import { MonthGrid } from '../components/calendar/MonthGrid'
import { TileFace, tileLabel } from '../components/calendar/AppointmentTile'
import { EditAppointmentPanel } from '../components/calendar/EditAppointmentPanel'

type View = 'day' | 'week' | 'month'

const VIEW_OPTIONS: { value: View; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
]

function parseView(v: string | null): View | null {
  return v === 'day' || v === 'week' || v === 'month' ? v : null
}

function parseDay(v: string | null): Date | null {
  if (!v) return null
  const d = parseISO(v)
  return isValid(d) ? startOfDay(d) : null
}

interface Proposal {
  overKey: string
  start: Date
  end: Date
  staffId: ID
  startMin: number
  endMin: number
}

interface DragState extends Proposal {
  id: ID
  reason: string | null
}

/** Pointer first (precise for mouse and touch); rectangles for keyboard dragging. */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  return hits.length ? hits : rectIntersection(args)
}

export default function CalendarPage() {
  const db = useDb()
  const navigate = useNavigate()
  const terms = useTerms()
  const { patientById, serviceById, staffById } = useLookups()
  const { mutate, patchLocal } = useData()
  const toast = useToast()
  const check = useBookingCheck()
  const now = useNow(30_000)
  const isSmall = useMediaQuery('(max-width: 767px)')
  const isWide = useMediaQuery('(min-width: 1024px)')
  const [params, setParams] = useSearchParams()

  const view: View = parseView(params.get('view')) ?? (isSmall ? 'day' : 'week')
  const date = parseDay(params.get('date')) ?? startOfDay(now)
  const dateKey = fmt.iso(date)
  const selectedId = params.get('appointment')

  const setQuery = useCallback(
    (changes: Record<string, string | null>) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(changes)) {
            if (v === null) next.delete(k)
            else next.set(k, v)
          }
          return next
        },
        { replace: true },
      ),
    [setParams],
  )

  const [hiddenStaff, setHiddenStaff] = usePersistentState<ID[]>('slotwise.calendar.hiddenStaff', [])
  const [filters, setFilters] = usePersistentState<CalendarFilters>('slotwise.calendar.filters', DEFAULT_FILTERS)

  const interval = db.settings.slotIntervalMin
  const hours = useMemo(() => visibleHours(db.settings.openingHours), [db.settings.openingHours])
  const hourPx = 72
  const pxPerMin = hourPx / 60

  const range = useMemo(() => {
    const d = parseISO(dateKey)
    if (view === 'day') return { start: startOfDay(d), end: endOfDay(d) }
    if (view === 'week') return weekBounds(d)
    return { start: startOfWeek(startOfMonth(d), WEEK_OPTIONS), end: endOfWeek(endOfMonth(d), WEEK_OPTIONS) }
  }, [view, dateKey])

  const calendarStaff = useMemo(() => db.staff.filter((s) => s.active), [db.staff])
  const visibleStaff = useMemo(() => calendarStaff.filter((s) => !hiddenStaff.includes(s.id)), [calendarStaff, hiddenStaff])

  const matchesFilters = useCallback(
    (a: Appointment) =>
      !hiddenStaff.includes(a.staffId) &&
      !filters.hiddenStatuses.includes(a.status) &&
      !filters.hiddenServices.includes(a.serviceId),
    [hiddenStaff, filters],
  )

  const visible = useMemo(() => {
    const from = range.start.getTime()
    const to = range.end.getTime()
    return db.appointments
      .filter((a) => {
        const t = Date.parse(a.start)
        return t >= from && t <= to && matchesFilters(a)
      })
      .sort((a, b) => a.start.localeCompare(b.start))
  }, [db.appointments, range, matchesFilters])

  const marked = useMemo(
    () =>
      new Set(
        db.appointments
          .filter((a) => isBlocking(a.status) && !hiddenStaff.includes(a.staffId))
          .map((a) => fmt.iso(a.start)),
      ),
    [db.appointments, hiddenStaff],
  )

  /* ----------------------------------------------------------- columns */

  const columns = useMemo<GridColumn[]>(() => {
    if (view === 'month') return []
    if (view === 'week') {
      return eachDayOfInterval(range).map((day) => {
        const open = db.settings.openingHours[getISODay(day) as Weekday]
        return {
          key: `col:${fmt.iso(day)}`,
          date: day,
          open: open ? { start: timeToMinutes(open.start), end: timeToMinutes(open.end) } : null,
          isToday: isToday(day),
          appointments: visible.filter((a) => isSameDay(new Date(a.start), day)),
          header: (
            <button
              type="button"
              onClick={() => setQuery({ view: 'day', date: fmt.iso(day) })}
              className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 hover:bg-panel-3"
              aria-label={`Show ${fmt.dayFull(day)} in day view`}
            >
              <span className={cn('text-[13px] font-semibold', isToday(day) ? 'text-brand-soft' : 'text-ink')}>
                {fmt.weekdayShort(day)}
              </span>
              <span
                className={cn(
                  'text-[13px] font-semibold',
                  isToday(day) ? 'rounded-full bg-brand px-1.5 text-white' : 'text-ink',
                )}
              >
                {day.getDate()}
              </span>
            </button>
          ),
        }
      })
    }
    const day = range.start
    return visibleStaff.map((s) => {
      const w = getWorkingWindow(s, day, db.settings.openingHours)
      return {
        key: `col:${s.id}`,
        date: day,
        staffId: s.id,
        open: w ? { start: minutesOfDay(w.start), end: minutesOfDay(w.end) } : null,
        isToday: isToday(day),
        appointments: visible.filter((a) => a.staffId === s.id),
        header: (
          <span className="flex items-center justify-center gap-2 text-left">
            <Avatar name={s.name} seed={s.id} size="xs" />
            <span className="min-w-0">
              <span className="block truncate text-[12.5px] font-semibold text-ink">{s.name}</span>
              <span className="block truncate text-[11px] text-muted">{w ? fmt.timeRange(w.start, w.end) : 'Not working'}</span>
            </span>
          </span>
        ),
      }
    })
  }, [view, range, visible, visibleStaff, db.settings.openingHours, setQuery])

  const monthDays = useMemo(() => (view === 'month' ? eachDayOfInterval(range) : []), [view, range])
  const byDay = useMemo(() => {
    const map = new Map<string, Appointment[]>()
    if (view !== 'month') return map
    for (const a of visible) {
      const k = fmt.iso(a.start)
      map.set(k, [...(map.get(k) ?? []), a])
    }
    return map
  }, [view, visible])

  /* -------------------------------------------------------- navigation */

  const step = (dir: 1 | -1) => {
    const next = view === 'day' ? addDays(date, dir) : view === 'week' ? addWeeks(date, dir) : addMonths(date, dir)
    setQuery({ date: fmt.iso(next) })
  }
  const title =
    view === 'day' ? fmt.dayFull(date) : view === 'week' ? formatDateRange(range.start, range.end) : fmt.month(date)
  const showingToday = view === 'day' ? isToday(date) : now >= range.start && now <= range.end

  const open = (id: ID) => setQuery({ appointment: id })
  const close = () => {
    const id = selectedId
    setQuery({ appointment: null })
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-appointment="${id}"]`)?.focus())
  }
  const selected = selectedId ? db.appointments.find((a) => a.id === selectedId) : undefined

  /* -------------------------------------------------------------- drag */

  const [activeId, setActiveId] = useState<ID | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  // Keyboard dragging moves by one slot vertically and one column (or day cell) sideways.
  const keyboardStep = useRef(() => ({ dx: 0, dy: 0 }))
  keyboardStep.current = () => {
    const el = gridRef.current
    if (!el) return { dx: 0, dy: interval * pxPerMin }
    if (view === 'month') {
      const cell = el.querySelector<HTMLElement>('[data-month-cell]')
      return { dx: cell?.offsetWidth ?? 100, dy: cell?.offsetHeight ?? 110 }
    }
    const col = el.querySelector<HTMLElement>('[data-grid-column]')
    return { dx: col?.offsetWidth ?? 120, dy: interval * pxPerMin }
  }
  const coordinateGetter = useCallback<KeyboardCoordinateGetter>((event, { currentCoordinates: c }) => {
    const { dx, dy } = keyboardStep.current()
    switch (event.code) {
      case 'ArrowRight':
        return { ...c, x: c.x + dx }
      case 'ArrowLeft':
        return { ...c, x: c.x - dx }
      case 'ArrowDown':
        return { ...c, y: c.y + dy }
      case 'ArrowUp':
        return { ...c, y: c.y - dy }
    }
    return undefined
  }, [])

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
      coordinateGetter,
    }),
  )

  const propose = (a: Appointment, over: Over | null, delta: { x: number; y: number }): Proposal | null => {
    if (!over) return null
    const data = over.data.current as { date: Date; staffId?: ID } | undefined
    if (!data) return null
    const durationMin = (Date.parse(a.end) - Date.parse(a.start)) / 60_000
    let startMin = minutesOfDay(a.start)
    if (view !== 'month') {
      startMin = snapMinutes(startMin + delta.y / pxPerMin, interval)
      startMin = Math.min(Math.max(startMin, hours.start), hours.end - durationMin)
    }
    const start = atMinutes(data.date, startMin)
    return {
      overKey: String(over.id),
      start,
      end: addMinutes(start, durationMin),
      staffId: data.staffId ?? a.staffId,
      startMin,
      endMin: startMin + durationMin,
    }
  }

  const reasonFor = (a: Appointment, p: Proposal) =>
    check({ id: a.id, patientId: a.patientId, serviceId: a.serviceId, staffId: p.staffId, start: p.start, end: p.end })

  const findAppointment = (id: ID) => db.appointments.find((a) => a.id === id)

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id))

  const onDragMove = (e: DragMoveEvent) => {
    const a = findAppointment(String(e.active.id))
    const p = a ? propose(a, e.over, e.delta) : null
    if (!a || !p) {
      if (drag) setDrag(null)
      return
    }
    if (drag && drag.overKey === p.overKey && drag.startMin === p.startMin && drag.staffId === p.staffId) return
    setDrag({ ...p, id: a.id, reason: reasonFor(a, p) })
  }

  const describe = (a: Appointment) => {
    const p = patientById.get(a.patientId)
    return p ? `${p.firstName} ${p.lastName}` : `The ${terms.personLower}`
  }

  const undoMove = async (a: Appointment, before: Pick<Appointment, 'start' | 'end' | 'staffId'>) => {
    const reason = check({
      id: a.id,
      patientId: a.patientId,
      serviceId: a.serviceId,
      staffId: before.staffId,
      start: new Date(before.start),
      end: new Date(before.end),
    })
    if (reason) {
      toast.error('Could not undo the move', reason)
      return
    }
    patchLocal((d) => ({ ...d, appointments: d.appointments.map((x) => (x.id === a.id ? { ...x, ...before } : x)) }))
    try {
      await mutate((r) => r.updateAppointment(a.id, before))
      toast.info('Move undone', `${describe(a)} is back at ${fmt.dayTime(before.start)}.`)
    } catch (err) {
      toast.error('Could not undo the move', err instanceof Error ? err.message : undefined)
    }
  }

  const onDragEnd = async (e: DragEndEvent) => {
    setActiveId(null)
    setDrag(null)
    const a = findAppointment(String(e.active.id))
    const p = a ? propose(a, e.over, e.delta) : null
    if (!a || !p) return
    if (p.start.getTime() === Date.parse(a.start) && p.staffId === a.staffId) return

    const reason = reasonFor(a, p)
    if (reason) {
      toast.error('Cannot move this appointment', reason)
      return
    }
    const before = { start: a.start, end: a.end, staffId: a.staffId }
    const after = { start: p.start.toISOString(), end: p.end.toISOString(), staffId: p.staffId }
    patchLocal((d) => ({ ...d, appointments: d.appointments.map((x) => (x.id === a.id ? { ...x, ...after } : x)) }))
    try {
      await mutate((r) => r.updateAppointment(a.id, after))
      toast.success('Appointment moved', `${describe(a)}, ${fmt.dayTime(p.start)} with ${staffById.get(p.staffId)?.name}.`, {
        action: { label: 'Undo', onClick: () => void undoMove(a, before) },
      })
    } catch (err) {
      toast.error('Could not move the appointment', err instanceof Error ? err.message : undefined)
    }
  }

  const onDragCancel = () => {
    setActiveId(null)
    setDrag(null)
  }

  const activeAppointment = activeId ? findAppointment(activeId) : undefined
  const ghost: Ghost | null =
    drag && view !== 'month'
      ? { columnKey: drag.overKey, startMin: drag.startMin, endMin: drag.endMin, ok: drag.reason === null }
      : null
  const monthGhost = drag && view === 'month' ? { day: drag.overKey.replace('day:', ''), ok: drag.reason === null } : null

  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      const a = findAppointment(String(active.id))
      return a
        ? `Picked up ${tileLabel({ appointment: a, patient: patientById.get(a.patientId), service: serviceById.get(a.serviceId), staff: staffById.get(a.staffId) })}. Arrow keys move it by ${interval} minutes or one column. Press Space to drop or Escape to cancel.`
        : undefined
    },
    onDragOver: () => undefined,
    onDragMove: () => undefined,
    onDragEnd: ({ over }) => (over ? undefined : 'Dropped outside the calendar. Nothing changed.'),
    onDragCancel: () => 'Move cancelled. Nothing changed.',
  }

  /* ------------------------------------------------------------ export */

  const exportCsv = () => {
    const exportRange = view === 'month' ? { start: startOfMonth(date), end: endOfMonth(date) } : range
    const rows = visible.filter((a) => {
      const t = Date.parse(a.start)
      return t >= exportRange.start.getTime() && t <= exportRange.end.getTime()
    })
    if (rows.length === 0) {
      toast.info('Nothing to export', 'No appointments match this view and your filters.')
      return
    }
    const header = ['Date', 'Start', 'End', terms.person, `${terms.person} number`, 'Service', 'Staff', 'Status', 'Booked via', 'Notes']
    const data = rows.map((a) => {
      const p = patientById.get(a.patientId)
      return [
        fmt.dateNumeric(a.start),
        fmt.time(a.start),
        fmt.time(a.end),
        p ? `${p.firstName} ${p.lastName}` : '',
        p?.code ?? '',
        serviceById.get(a.serviceId)?.name ?? '',
        staffById.get(a.staffId)?.name ?? '',
        STATUS_META[a.status].label,
        a.source === 'online' ? 'Online' : 'Staff',
        a.notes,
      ]
    })
    const filename = `slotwise-appointments-${fmt.iso(exportRange.start)}-to-${fmt.iso(exportRange.end)}.csv`
    downloadCsv(filename, toCsv(header, data))
    toast.success(`Exported ${rows.length} ${rows.length === 1 ? 'appointment' : 'appointments'}`, filename)
  }

  /* ------------------------------------------------------------ render */

  const filterCount = activeFilterCount(filters)
  const countText =
    visible.length === 0
      ? 'No appointments'
      : `${visible.length} ${visible.length === 1 ? 'appointment' : 'appointments'}`

  const sideColumn = (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1 xl:content-start">
      <Panel className="p-4">
        <MiniCalendar
          value={date}
          onChange={(d) => setQuery({ date: fmt.iso(d) })}
          marked={marked}
          highlightWeek={view === 'week'}
        />
      </Panel>
      <Panel className="p-4">
        <StaffFilter staff={calendarStaff} hidden={hiddenStaff} onChange={setHiddenStaff} />
      </Panel>
    </div>
  )

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle="Drag an appointment to move it. Click one to edit it."
        toolbar={
          <>
            <FilterMenu filters={filters} onChange={setFilters} services={db.services} />
            <Button icon={<Download />} onClick={exportCsv}>
              Export
            </Button>
          </>
        }
        actions={
          <ButtonLink to={`/appointments/new?date=${dateKey}`} variant="primary" icon={<Plus />}>
            New Appointment
          </ButtonLink>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[272px_minmax(0,1fr)]">
        {isSmall ? (
          <details className="group panel overflow-hidden">
            <summary className="cursor-pointer list-none px-4 py-3 font-semibold text-ink marker:hidden">
              Month and staff filter
              <span className="ml-2 text-xs font-normal text-muted">
                {visibleStaff.length} of {calendarStaff.length} staff shown
              </span>
            </summary>
            <div className="border-t border-line-soft p-3 [&_.panel]:border-0 [&_.panel]:shadow-none">{sideColumn}</div>
          </details>
        ) : (
          sideColumn
        )}

        <Panel className="relative min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line-soft px-4 py-3">
            <h2 className="text-[15px] font-semibold text-ink" aria-live="polite">
              {title}
            </h2>
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => step(-1)}
                className="rounded-md p-1.5 text-muted hover:bg-panel-3 hover:text-ink"
                aria-label={`Previous ${view}`}
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                className="rounded-md p-1.5 text-muted hover:bg-panel-3 hover:text-ink"
                aria-label={`Next ${view}`}
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
            <Button
              size="sm"
              variant={showingToday ? 'secondary' : 'primary'}
              className="h-7 rounded-full px-3"
              onClick={() => setQuery({ date: fmt.iso(now) })}
            >
              Today
            </Button>
            <span className="text-xs text-muted">
              {countText}
              {filterCount > 0 && (
                <>
                  , filtered.{' '}
                  <button
                    type="button"
                    className="font-semibold text-brand-soft hover:text-ink"
                    onClick={() => setFilters({ hiddenStatuses: [], hiddenServices: [] })}
                  >
                    Show all
                  </button>
                </>
              )}
            </span>
            <Segmented
              className="ml-auto"
              label="Calendar view"
              value={view}
              onChange={(v) => setQuery({ view: v })}
              options={VIEW_OPTIONS}
            />
          </div>

          <DndContext
            sensors={sensors}
            collisionDetection={collision}
            onDragStart={onDragStart}
            onDragMove={onDragMove}
            onDragEnd={(e) => void onDragEnd(e)}
            onDragCancel={onDragCancel}
            accessibility={{
              announcements,
              screenReaderInstructions: {
                draggable:
                  'Press Enter to edit this appointment. Press Space to pick it up, the arrow keys to move it, Space again to drop it, or Escape to cancel.',
              },
            }}
          >
            <div ref={gridRef}>
              {view === 'month' ? (
                <MonthGrid
                  month={date}
                  days={monthDays}
                  byDay={byDay}
                  selectedId={selectedId}
                  onOpen={open}
                  onShowDay={(d) => setQuery({ view: 'day', date: fmt.iso(d) })}
                  ghost={monthGhost}
                />
              ) : columns.length === 0 ? (
                <EmptyState
                  className="py-24"
                  icon={<CalendarOff />}
                  title="No staff selected"
                  description="Tick at least one person in the staff list to see their diary."
                  action={
                    <Button size="sm" variant="primary" onClick={() => setHiddenStaff([])}>
                      Show all staff
                    </Button>
                  }
                />
              ) : (
                <TimeGrid
                  columns={columns}
                  hours={hours}
                  hourPx={hourPx}
                  minColumnWidth={view === 'week' ? 104 : 150}
                  selectedId={selectedId}
                  onOpen={open}
                  now={now}
                  ghost={ghost}
                  showStaffOnTiles={view === 'week'}
                  slotIntervalMin={db.settings.slotIntervalMin}
                  onSlotClick={(day, minutes, staffId) => {
                    const q = new URLSearchParams({ date: fmt.iso(day), time: minutesToTime(minutes) })
                    if (staffId) q.set('staff', staffId)
                    navigate(`/appointments/new?${q}`)
                  }}
                />
              )}
            </div>

            <DragOverlay dropAnimation={null}>
              {activeAppointment && (
                <div
                  className={cn(
                    'relative h-full w-full cursor-grabbing rounded-[8px] opacity-95 shadow-[var(--shadow-pop)] ring-2',
                    !drag ? 'ring-white/40' : drag.reason ? 'ring-bad' : 'ring-good',
                  )}
                >
                  <TileFace
                    appointment={activeAppointment}
                    patient={patientById.get(activeAppointment.patientId)}
                    service={serviceById.get(activeAppointment.serviceId)}
                    staff={staffById.get(activeAppointment.staffId)}
                    height={view === 'month' ? 22 : 64}
                  />
                  {drag && (
                    <span
                      className={cn(
                        'absolute -top-7 left-0 flex items-center gap-1 rounded-md border bg-panel-2 px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap shadow-[var(--shadow-pop)]',
                        drag.reason ? 'border-bad/50 text-bad' : 'border-good/50 text-good',
                      )}
                    >
                      {view === 'month' ? fmt.dayShort(drag.start) : fmt.timeRange(drag.start, drag.end)}
                      {view === 'day' && drag.staffId !== activeAppointment.staffId && `, ${staffById.get(drag.staffId)?.name}`}
                    </span>
                  )}
                </div>
              )}
            </DragOverlay>
          </DndContext>

          <p className="sr-only" aria-live="polite">
            {drag
              ? `${fmt.dayShort(drag.start)} ${fmt.timeRange(drag.start, drag.end)} with ${staffById.get(drag.staffId)?.name}. ${drag.reason ?? 'This time is free.'}`
              : ''}
          </p>

          {drag?.reason && (
            <div className="pointer-events-none fixed inset-x-4 bottom-6 z-[80] flex justify-center" aria-hidden>
              <p className="max-w-md rounded-lg border border-bad/50 bg-panel-2 px-3.5 py-2.5 text-[12.5px] text-ink shadow-[var(--shadow-pop)]">
                <span className="font-semibold text-bad">Cannot drop here. </span>
                {drag.reason}
              </p>
            </div>
          )}

          {selected && isWide && (
            <aside
              className="absolute top-3 right-3 z-30 flex max-h-[calc(100%-1.5rem)] w-[320px] animate-pop-in flex-col overflow-hidden rounded-[var(--radius-panel)] border border-line-strong/70 bg-panel shadow-[var(--shadow-pop)]"
              aria-label="Edit appointment"
            >
              <EditAppointmentPanel appointment={selected} onClose={close} />
            </aside>
          )}
        </Panel>
      </div>

      {selected && !isWide && (
        <Dialog open onClose={close} title="Edit Appointment" placement="right">
          <EditAppointmentPanel appointment={selected} onClose={close} showHeader={false} />
        </Dialog>
      )}
    </>
  )
}
