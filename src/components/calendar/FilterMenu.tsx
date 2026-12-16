import { useRef, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import type { AppointmentStatus, ID, Service } from '../../types'
import { APPOINTMENT_STATUSES } from '../../types'
import { STATUS_META } from '../../lib/status'
import { useDismiss } from '../../hooks/useDismiss'
import { Button } from '../ui/Button'
import { Checkbox } from '../ui/Checkbox'
import { StatusDot } from '../ui/StatusPill'
import { ServiceIcon } from '../ui/ServiceIcon'

export interface CalendarFilters {
  hiddenStatuses: AppointmentStatus[]
  hiddenServices: ID[]
}

export const DEFAULT_FILTERS: CalendarFilters = { hiddenStatuses: ['cancelled'], hiddenServices: [] }

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

export function activeFilterCount(f: CalendarFilters): number {
  return f.hiddenStatuses.length + f.hiddenServices.length
}

export function FilterMenu({
  filters,
  onChange,
  services,
}: {
  filters: CalendarFilters
  onChange: (f: CalendarFilters) => void
  services: Service[]
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useDismiss(root, open, () => setOpen(false))
  const count = activeFilterCount(filters)

  return (
    <div ref={root} className="relative">
      <Button
        icon={<SlidersHorizontal />}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
      >
        Filter
        {count > 0 && (
          <span className="ml-0.5 rounded-full bg-surface-3 px-1.5 text-[11px] leading-[18px] text-ink" aria-label={`${count} hidden`}>
            {count}
          </span>
        )}
      </Button>
      {open && (
        <div className="absolute left-0 z-40 mt-2 w-[min(19rem,calc(100vw-2rem))] animate-pop-in rounded-lg border border-line bg-surface p-4 shadow-[var(--shadow-pop)]">
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-muted">Show statuses</legend>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              {APPOINTMENT_STATUSES.map((s) => (
                <label key={s} className="flex cursor-pointer items-center gap-2 text-[12.5px] text-ink">
                  <Checkbox
                    checked={!filters.hiddenStatuses.includes(s)}
                    onChange={() => onChange({ ...filters, hiddenStatuses: toggle(filters.hiddenStatuses, s) })}
                  />
                  <StatusDot status={s} />
                  {STATUS_META[s].label}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-4">
            <legend className="mb-2 text-xs font-medium text-muted">Show services</legend>
            <div className="space-y-2">
              {services.map((s) => (
                <label key={s.id} className="flex cursor-pointer items-center gap-2 text-[12.5px] text-ink">
                  <Checkbox
                    checked={!filters.hiddenServices.includes(s.id)}
                    onChange={() => onChange({ ...filters, hiddenServices: toggle(filters.hiddenServices, s.id) })}
                  />
                  <ServiceIcon icon={s.icon} className="size-3.5 text-muted" />
                  {s.name}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-4 flex justify-between gap-2 border-t border-line-soft pt-3">
            <Button size="sm" variant="ghost" onClick={() => onChange({ hiddenStatuses: [], hiddenServices: [] })}>
              Show everything
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onChange(DEFAULT_FILTERS)}>
              Reset
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
