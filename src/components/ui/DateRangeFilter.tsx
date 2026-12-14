import { useRef, useState } from 'react'
import { CalendarDays, Check, ChevronDown } from 'lucide-react'
import { endOfDay, startOfDay } from 'date-fns'
import { useDismiss } from '../../hooks/useDismiss'
import { fmt, formatDateRange } from '../../lib/dates'
import { PRESET_LABELS, presetRange, type OpenRange, type RangePreset } from '../../lib/ranges'
import { cn } from '../../lib/cn'
import { DatePicker } from '../calendar/DatePicker'
import { Button } from './Button'

export interface RangeValue {
  preset: RangePreset
  /** Only used when preset is 'custom'. */
  from?: Date | null
  to?: Date | null
}

export function resolveRange(value: RangeValue, now: Date): OpenRange {
  if (value.preset === 'custom') {
    return {
      start: value.from ? startOfDay(value.from) : null,
      end: value.to ? endOfDay(value.to) : null,
    }
  }
  return presetRange(value.preset, now)
}

export function describeRange(r: OpenRange): string {
  if (r.start && r.end) return formatDateRange(r.start, r.end)
  if (r.start) return `From ${fmt.date(r.start)}`
  if (r.end) return `Up to ${fmt.date(r.end)}`
  return 'All dates'
}

interface DateRangeFilterProps {
  value: RangeValue
  onChange: (value: RangeValue) => void
  presets: Exclude<RangePreset, 'custom'>[]
  now: Date
  align?: 'left' | 'right'
  className?: string
}

/** A button showing the active range, opening presets and a custom from/to picker. */
export function DateRangeFilter({ value, onChange, presets, now, align = 'left', className }: DateRangeFilterProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useDismiss(root, open, () => setOpen(false))

  const current = resolveRange(value, now)
  const [from, setFrom] = useState<Date>(current.start ?? startOfDay(now))
  const [to, setTo] = useState<Date>(current.end ?? endOfDay(now))
  const invalid = from.getTime() > to.getTime()

  const toggle = () => {
    if (!open) {
      setFrom(current.start ?? startOfDay(now))
      setTo(current.end ?? current.start ?? endOfDay(now))
    }
    setOpen((o) => !o)
  }

  const choose = (next: RangeValue) => {
    onChange(next)
    setOpen(false)
    button.current?.focus()
  }

  return (
    <div ref={root} className={cn('relative', className)}>
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="field flex w-full items-center gap-2 text-left whitespace-nowrap"
      >
        <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="sr-only">Date range: </span>
        <span className="flex-1 truncate">
          {value.preset === 'upcoming' || value.preset === 'all' ? PRESET_LABELS[value.preset] : describeRange(current)}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Choose a date range"
          className={cn(
            'absolute z-40 mt-1.5 flex w-[min(30rem,calc(100vw-2rem))] animate-pop-in flex-col gap-3 rounded-xl border border-line bg-panel-2 p-3 shadow-[var(--shadow-pop)] sm:flex-row',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          <ul className="grid grid-cols-2 gap-0.5 sm:w-40 sm:grid-cols-1" aria-label="Presets">
            {presets.map((p) => {
              const active = value.preset === p
              return (
                <li key={p}>
                  <button
                    type="button"
                    onClick={() => choose({ preset: p })}
                    aria-pressed={active}
                    className={cn(
                      'flex h-8 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-[13px]',
                      active ? 'bg-brand/20 font-semibold text-ink' : 'text-body hover:bg-panel-3 hover:text-ink',
                    )}
                  >
                    {PRESET_LABELS[p]}
                    {active && <Check className="size-3.5 text-brand-soft" aria-hidden />}
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="flex flex-1 flex-col gap-2.5 border-line-soft pt-3 max-sm:border-t sm:border-l sm:pt-0 sm:pl-3">
            <p className="text-xs font-semibold text-muted">Custom range</p>
            <div>
              <label className="label" htmlFor="range-from">
                From
              </label>
              <DatePicker id="range-from" value={from} onChange={setFrom} />
            </div>
            <div>
              <label className="label" htmlFor="range-to">
                To
              </label>
              <DatePicker id="range-to" value={to} onChange={setTo} />
            </div>
            {invalid && <p className="text-xs text-bad">The end date must be on or after the start date.</p>}
            <Button
              variant="primary"
              size="sm"
              className="mt-auto"
              disabled={invalid}
              onClick={() => choose({ preset: 'custom', from, to })}
            >
              Apply range
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
