import type { KeyboardEvent } from 'react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { isSameMonth, isToday } from 'date-fns'
import type { Appointment, ID } from '../../types'
import { useLookups } from '../../state/DataContext'
import { fmt } from '../../lib/dates'
import { isOpen } from '../../lib/status'
import { cn } from '../../lib/cn'
import { tileLabel } from './AppointmentTile'
import { SERVICE_STRIPE } from '../ui/serviceColor'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MAX_CHIPS = 3

interface MonthGridProps {
  month: Date
  days: Date[]
  byDay: Map<string, Appointment[]>
  selectedId: ID | null
  onOpen: (id: ID) => void
  onShowDay: (date: Date) => void
  /** yyyy-MM-dd of the cell being dragged over, with whether the drop is allowed. */
  ghost: { day: string; ok: boolean } | null
}

export function MonthGrid({ month, days, byDay, selectedId, onOpen, onShowDay, ghost }: MonthGridProps) {
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[640px]">
        <div className="grid grid-cols-7 border-b border-line-soft">
          {WEEKDAYS.map((d) => (
            <div key={d} className="px-2 py-2.5 text-center text-xs font-medium text-muted">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const iso = fmt.iso(day)
            return (
              <MonthCell
                key={iso}
                day={day}
                inMonth={isSameMonth(day, month)}
                appointments={byDay.get(iso) ?? []}
                selectedId={selectedId}
                onOpen={onOpen}
                onShowDay={onShowDay}
                ghost={ghost?.day === iso ? ghost : null}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}

interface MonthCellProps {
  day: Date
  inMonth: boolean
  appointments: Appointment[]
  selectedId: ID | null
  onOpen: (id: ID) => void
  onShowDay: (date: Date) => void
  ghost: { ok: boolean } | null
}

function MonthCell({ day, inMonth, appointments, selectedId, onOpen, onShowDay, ghost }: MonthCellProps) {
  const { setNodeRef } = useDroppable({ id: `day:${fmt.iso(day)}`, data: { date: day } })
  const today = isToday(day)
  const extra = appointments.length - MAX_CHIPS

  return (
    <div
      ref={setNodeRef}
      data-month-cell
      className={cn(
        'relative min-h-[112px] border-r border-b border-line-soft p-1.5 [&:nth-child(7n)]:border-r-0',
        !inMonth && 'bg-sunken',
        ghost && (ghost.ok ? 'bg-good/10 ring-2 ring-good ring-inset' : 'bg-bad/10 ring-2 ring-bad ring-inset'),
      )}
    >
      <button
        type="button"
        onClick={() => onShowDay(day)}
        aria-label={`Show ${fmt.dayFull(day)} in day view, ${appointments.length} appointments`}
        className={cn(
          'mb-1 flex size-6 items-center justify-center rounded-full text-xs font-medium hover:bg-surface-2',
          today ? 'bg-ink text-white hover:bg-ink/85' : inMonth ? 'text-ink' : 'text-muted',
        )}
      >
        {day.getDate()}
      </button>
      <ul className="space-y-1">
        {appointments.slice(0, MAX_CHIPS).map((a) => (
          <li key={a.id}>
            <MonthChip appointment={a} selected={a.id === selectedId} onOpen={() => onOpen(a.id)} />
          </li>
        ))}
      </ul>
      {extra > 0 && (
        <button
          type="button"
          onClick={() => onShowDay(day)}
          className="mt-1 rounded px-1 text-[11px] font-medium text-accent hover:text-accent-hover hover:underline"
        >
          {extra} more
        </button>
      )}
    </div>
  )
}

function MonthChip({ appointment: a, selected, onOpen }: { appointment: Appointment; selected: boolean; onOpen: () => void }) {
  const { patientById, serviceById, staffById } = useLookups()
  const patient = patientById.get(a.patientId)
  const service = serviceById.get(a.serviceId)
  const draggable = isOpen(a.status)
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: a.id,
    data: { appointment: a },
    disabled: !draggable,
  })
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    listeners?.onKeyDown?.(e)
    if (e.key === 'Enter' && !isDragging) {
      e.preventDefault()
      onOpen()
    }
  }
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      // Still clickable to open when not draggable, so never announce it as disabled.
      aria-disabled={undefined}
      onKeyDown={onKeyDown}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      aria-roledescription={draggable ? 'draggable appointment' : 'appointment'}
      aria-label={tileLabel({ appointment: a, patient, service, staff: staffById.get(a.staffId) })}
      aria-pressed={selected}
      className={cn(
        'flex h-[22px] items-center gap-1 overflow-hidden rounded border border-l-[3px] border-line px-1.5 text-[11px] font-medium text-ink focus-visible:outline-2 focus-visible:outline-ink',
        SERVICE_STRIPE[service?.color ?? 'lavender'],
        selected ? 'bg-surface-2 ring-2 ring-ink' : 'bg-surface',
        (a.status === 'cancelled' || a.status === 'no_show') && 'bg-surface-2 text-muted',
        a.status === 'cancelled' && 'line-through',
        a.status === 'pending' && !selected && 'border-dashed border-line-strong',
        draggable ? 'cursor-grab' : 'cursor-pointer',
        isDragging && 'opacity-35',
      )}
    >
      <span className="shrink-0 tabular-nums">{fmt.time(a.start)}</span>
      <span className="truncate">{patient ? `${patient.firstName[0]}. ${patient.lastName}` : 'Unknown'}</span>
    </div>
  )
}
