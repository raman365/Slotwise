import type { ReactNode } from 'react'
import { useDroppable } from '@dnd-kit/core'
import type { Appointment, ID } from '../../types'
import { useLookups } from '../../state/DataContext'
import { layoutColumn } from '../../lib/calendarLayout'
import { fmt, minutesOfDay, minutesToTime } from '../../lib/dates'
import { isOpen } from '../../lib/status'
import { cn } from '../../lib/cn'
import { DraggableTile } from './AppointmentTile'

export interface GridColumn {
  /** Droppable id, unique per column. */
  key: string
  date: Date
  /** Set in the day view, where each column is one staff member. */
  staffId?: ID
  header: ReactNode
  /** Minutes from midnight when bookings are possible in this column. */
  open: { start: number; end: number } | null
  isToday: boolean
  appointments: Appointment[]
}

export interface Ghost {
  columnKey: string
  startMin: number
  endMin: number
  ok: boolean
}

interface TimeGridProps {
  columns: GridColumn[]
  hours: { start: number; end: number }
  hourPx: number
  minColumnWidth: number
  selectedId: ID | null
  onOpen: (id: ID) => void
  now: Date
  ghost: Ghost | null
  showStaffOnTiles: boolean
  /** Click on free space inside working hours: start a booking at that time. */
  onSlotClick?: (date: Date, minutes: number, staffId?: ID) => void
  slotIntervalMin?: number
}

const HATCH =
  'bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.035)_0_6px,transparent_6px_12px)] bg-night-2/40'

export function TimeGrid({
  columns,
  hours,
  hourPx,
  minColumnWidth,
  selectedId,
  onOpen,
  now,
  ghost,
  showStaffOnTiles,
  onSlotClick,
  slotIntervalMin = 15,
}: TimeGridProps) {
  const pxPerMin = hourPx / 60
  const totalHeight = (hours.end - hours.start) * pxPerMin
  const hourMarks = Array.from({ length: (hours.end - hours.start) / 60 + 1 }, (_, i) => hours.start + i * 60)
  const nowMin = minutesOfDay(now)
  const todayIndex = columns.findIndex((c) => c.isToday)
  const showNow = todayIndex !== -1 && nowMin >= hours.start && nowMin <= hours.end
  const nowTop = (nowMin - hours.start) * pxPerMin

  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth: 56 + columns.length * minColumnWidth }}>
        {/* Column headers */}
        <div className="sticky top-0 z-20 flex border-b border-line-soft bg-panel/95 backdrop-blur">
          <div className="sticky left-0 z-10 w-14 shrink-0 bg-panel/95" />
          {columns.map((c) => (
            <div
              key={c.key}
              className={cn(
                'min-w-0 flex-1 border-l border-line-soft px-2 py-2.5 text-center',
                c.isToday && 'bg-brand/8',
              )}
            >
              {c.header}
            </div>
          ))}
        </div>

        {/* Body */}
        <div className="relative flex" style={{ height: totalHeight + 16 }}>
          {/* Time gutter */}
          <div className="sticky left-0 z-10 w-14 shrink-0 bg-panel" aria-hidden>
            {hourMarks.map((m) => (
              <span
                key={m}
                className="absolute right-2 -translate-y-1/2 text-[11px] font-medium text-faint"
                style={{ top: 8 + (m - hours.start) * pxPerMin }}
              >
                {minutesToTime(m)}
              </span>
            ))}
            {showNow && (
              <span
                className="absolute right-1 z-10 -translate-y-1/2 rounded-md bg-brand px-1 py-px text-[10.5px] font-semibold text-white"
                style={{ top: 8 + nowTop }}
              >
                {fmt.time(now)}
              </span>
            )}
          </div>

          <div className="relative flex min-w-0 flex-1 pt-2">
            {/* Hour and half-hour lines */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-2"
              style={{
                height: totalHeight,
                backgroundImage:
                  'linear-gradient(to bottom, var(--color-line-soft) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.025) 1px, transparent 1px)',
                backgroundSize: `100% ${hourPx}px, 100% ${hourPx / 2}px`,
              }}
            />

            {columns.map((c) => (
              <DayColumn
                key={c.key}
                column={c}
                hours={hours}
                pxPerMin={pxPerMin}
                height={totalHeight}
                selectedId={selectedId}
                onOpen={onOpen}
                now={now}
                ghost={ghost?.columnKey === c.key ? ghost : null}
                showStaffOnTiles={showStaffOnTiles}
                onSlotClick={onSlotClick}
                slotIntervalMin={slotIntervalMin}
              />
            ))}

            {showNow && (
              <div aria-hidden className="pointer-events-none absolute inset-x-0 z-[15]" style={{ top: 8 + nowTop }}>
                <div className="border-t border-dashed border-brand-soft/60" />
                <div
                  className="absolute -top-px h-0.5 bg-brand-soft"
                  style={{
                    left: `${(todayIndex / columns.length) * 100}%`,
                    width: `${100 / columns.length}%`,
                  }}
                >
                  <span className="absolute -top-[3px] -left-1 size-2 rounded-full bg-brand-soft shadow-[0_0_10px_2px_rgb(178_157_255/0.6)]" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

interface DayColumnProps {
  column: GridColumn
  hours: { start: number; end: number }
  pxPerMin: number
  height: number
  selectedId: ID | null
  onOpen: (id: ID) => void
  now: Date
  ghost: Ghost | null
  showStaffOnTiles: boolean
  onSlotClick?: (date: Date, minutes: number, staffId?: ID) => void
  slotIntervalMin: number
}

function DayColumn({
  column,
  hours,
  pxPerMin,
  height,
  selectedId,
  onOpen,
  now,
  ghost,
  showStaffOnTiles,
  onSlotClick,
  slotIntervalMin,
}: DayColumnProps) {
  const { patientById, serviceById, staffById } = useLookups()
  const { setNodeRef, isOver } = useDroppable({
    id: column.key,
    data: { date: column.date, staffId: column.staffId },
  })

  const placed = layoutColumn(
    column.appointments.map((a) => ({ id: a.id, start: minutesOfDay(a.start), end: minutesOfDay(a.end), a })),
  )

  const closedBlocks: { top: number; height: number }[] = []
  if (!column.open) {
    closedBlocks.push({ top: 0, height })
  } else {
    if (column.open.start > hours.start) {
      closedBlocks.push({ top: 0, height: (column.open.start - hours.start) * pxPerMin })
    }
    if (column.open.end < hours.end) {
      const top = (column.open.end - hours.start) * pxPerMin
      closedBlocks.push({ top, height: height - top })
    }
  }

  return (
    <div
      ref={setNodeRef}
      data-grid-column
      className={cn(
        'relative min-w-0 flex-1 border-l border-line-soft',
        isOver && 'bg-brand/[0.04]',
        onSlotClick && column.open && 'cursor-cell',
      )}
      style={{ height }}
      title={onSlotClick && column.open ? 'Click a free time to book it' : undefined}
      onClick={(e) => {
        // Only bare grid space: tiles and closed (hatched) time are children.
        if (!onSlotClick || !column.open || e.target !== e.currentTarget) return
        const minute = hours.start + e.nativeEvent.offsetY / pxPerMin
        if (minute < column.open.start || minute >= column.open.end) return
        onSlotClick(column.date, Math.floor(minute / slotIntervalMin) * slotIntervalMin, column.staffId)
      }}
    >
      {closedBlocks.map((b, i) => (
        <div key={i} aria-hidden className={cn('absolute inset-x-0', HATCH)} style={{ top: b.top, height: b.height }} />
      ))}

      {placed.map(({ item, lane, lanes }) => {
        const a = item.a
        const top = (item.start - hours.start) * pxPerMin
        const h = Math.max(14, (item.end - item.start) * pxPerMin)
        return (
          <DraggableTile
            key={a.id}
            appointment={a}
            patient={patientById.get(a.patientId)}
            service={serviceById.get(a.serviceId)}
            staff={staffById.get(a.staffId)}
            selected={a.id === selectedId}
            draggable={isOpen(a.status)}
            showStaff={showStaffOnTiles}
            past={new Date(a.end) <= now}
            height={h}
            onOpen={() => onOpen(a.id)}
            style={{
              top: top + 1,
              height: h - 2,
              left: `calc(${(lane / lanes) * 100}% + 2px)`,
              width: `calc(${100 / lanes}% - 4px)`,
            }}
          />
        )
      })}

      {ghost && (
        <div
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-x-1 z-30 flex items-start rounded-[7px] border-2 border-dashed px-1.5 py-0.5 text-[10.5px] font-semibold',
            ghost.ok ? 'border-good bg-good/10 text-good' : 'border-bad bg-bad/10 text-bad',
          )}
          style={{
            top: (ghost.startMin - hours.start) * pxPerMin + 1,
            height: Math.max(14, (ghost.endMin - ghost.startMin) * pxPerMin - 2),
          }}
        >
          {minutesToTime(ghost.startMin)}-{minutesToTime(ghost.endMin)}
        </div>
      )}
    </div>
  )
}
