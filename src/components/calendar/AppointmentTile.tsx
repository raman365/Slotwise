import type { CSSProperties, KeyboardEvent } from 'react'
import { useDraggable } from '@dnd-kit/core'
import type { Appointment, AppointmentStatus, Patient, Service, Staff, TileColor } from '../../types'
import { STATUS_META } from '../../lib/status'
import { fmt } from '../../lib/dates'
import { cn } from '../../lib/cn'
import { initials } from '../ui/Avatar'

export const TILE_BG: Record<TileColor, string> = {
  mint: 'tile-mint',
  lavender: 'tile-lavender',
  lemon: 'tile-lemon',
  sky: 'tile-sky',
  peach: 'tile-peach',
  rose: 'tile-rose',
}

const STATUS_BAR: Record<AppointmentStatus, string> = {
  confirmed: 'bg-st-confirmed',
  scheduled: 'bg-st-scheduled',
  in_progress: 'bg-st-progress',
  pending: 'bg-st-pending',
  cancelled: 'bg-st-cancelled',
  no_show: 'bg-st-noshow',
  completed: 'bg-[#2c8a57]',
}

export interface TileInfo {
  appointment: Appointment
  patient?: Patient
  service?: Service
  staff?: Staff
}

export function tileLabel({ appointment: a, patient, service, staff }: TileInfo): string {
  const who = patient ? `${patient.firstName} ${patient.lastName}` : 'Unknown'
  return `${who}, ${service?.name ?? 'Unknown service'} with ${staff?.name ?? 'unknown staff'}, ${fmt.dayShort(a.start)} ${fmt.timeRange(a.start, a.end)}, ${STATUS_META[a.status].label}`
}

interface TileFaceProps extends TileInfo {
  selected?: boolean
  /** Height in pixels; decides how many lines fit. */
  height: number
  showStaff?: boolean
  past?: boolean
  className?: string
}

/** The visual tile, shared by the grid and the drag overlay. */
export function TileFace({ appointment: a, patient, service, staff, selected, height, showStaff, past, className }: TileFaceProps) {
  const name = patient ? `${patient.firstName} ${patient.lastName}` : 'Unknown'
  const compact = height < 28
  const roomy = height >= 54
  const cancelled = a.status === 'cancelled'
  return (
    <div
      className={cn(
        'relative flex h-full w-full overflow-hidden rounded-[7px] text-left',
        selected
          ? 'bg-electric text-white shadow-[0_8px_24px_-8px_rgb(61_107_255/0.9)] ring-2 ring-white/25'
          : cn(TILE_BG[service?.color ?? 'lavender'], 'text-tile-ink'),
        !selected && a.status === 'pending' && 'outline-2 -outline-offset-2 outline-dashed outline-tile-ink/30',
        !selected && a.status === 'in_progress' && 'ring-2 ring-st-progress',
        !selected && (cancelled || a.status === 'no_show') && 'opacity-55',
        !selected && past && !cancelled && 'opacity-80',
        className,
      )}
    >
      <span aria-hidden className={cn('w-[3px] shrink-0', selected ? 'bg-white/60' : STATUS_BAR[a.status])} />
      <span
        className={cn(
          'min-w-0 flex-1',
          compact ? 'flex items-center gap-1 px-1.5' : 'px-1.5 py-1',
          showStaff && !compact && '@[96px]:pr-6',
        )}
      >
        {compact ? (
          <span className="truncate text-[10.5px] leading-none font-semibold">
            {fmt.time(a.start)} {name}
          </span>
        ) : (
          <>
            <span className={cn('block truncate text-[11.5px] leading-[14px] font-semibold', cancelled && 'line-through')}>
              {name}
            </span>
            <span className={cn('block truncate text-[10.5px] leading-[13px]', selected ? 'text-white/85' : 'text-tile-ink/75')}>
              {fmt.timeRange(a.start, a.end)}
            </span>
            {roomy && (
              <span className={cn('mt-0.5 block truncate text-[10.5px] leading-[13px]', selected ? 'text-white/85' : 'text-tile-ink/75')}>
                {service?.name}
              </span>
            )}
          </>
        )}
      </span>
      {showStaff && staff && !compact && (
        <span
          aria-hidden
          className={cn(
            'absolute top-1 right-1 hidden size-[18px] items-center justify-center rounded-full text-[8.5px] font-bold @[96px]:flex',
            selected ? 'bg-white/20 text-white' : 'bg-tile-ink/10 text-tile-ink',
          )}
        >
          {initials(staff.name)}
        </span>
      )}
    </div>
  )
}

interface DraggableTileProps extends TileInfo {
  style: CSSProperties
  height: number
  selected: boolean
  draggable: boolean
  showStaff?: boolean
  past?: boolean
  onOpen: () => void
}

/** A tile placed in the grid. Open appointments can be dragged with mouse, touch or keyboard (Space). */
export function DraggableTile({ style, height, selected, draggable, onOpen, ...info }: DraggableTileProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: info.appointment.id,
    data: { appointment: info.appointment },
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
      aria-label={tileLabel(info)}
      title={tileLabel(info)}
      aria-pressed={selected}
      data-appointment={info.appointment.id}
      style={style}
      className={cn(
        '@container absolute rounded-[7px] p-px focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white',
        draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
        isDragging && 'opacity-35',
        selected && 'z-10',
      )}
    >
      <TileFace {...info} selected={selected} height={height} />
    </div>
  )
}
