import { useEffect, useId, useRef, useState } from 'react'
import {
  addDays,
  addMonths,
  endOfWeek,
  isSameDay,
  isSameMonth,
  isSameWeek,
  isToday,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { fmt, WEEK_OPTIONS } from '../../lib/dates'
import { cn } from '../../lib/cn'

interface MiniCalendarProps {
  value: Date
  onChange: (date: Date) => void
  /** Days (yyyy-MM-dd) that get a small dot, e.g. days with appointments. */
  marked?: Set<string>
  /** Tint the week that contains `value` (for the week view). */
  highlightWeek?: boolean
  isDisabled?: (date: Date) => boolean
  className?: string
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/**
 * Month grid with Monday as the first day. Arrow keys move by day and week,
 * Page Up and Page Down by month, Home and End to the start and end of the week.
 */
export function MiniCalendar({ value, onChange, marked, highlightWeek, isDisabled, className }: MiniCalendarProps) {
  const [month, setMonth] = useState(() => startOfMonth(value))
  const [focusDate, setFocusDate] = useState(value)
  const keyboardMove = useRef(false)
  const grid = useRef<HTMLDivElement>(null)
  const titleId = useId()

  // Follow the selected date when it changes from outside (compared by day, not object identity).
  const valueKey = fmt.iso(value)
  useEffect(() => {
    const d = new Date(`${valueKey}T00:00:00`)
    setMonth(startOfMonth(d))
    setFocusDate(d)
  }, [valueKey])

  useEffect(() => {
    if (!keyboardMove.current) return
    keyboardMove.current = false
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${fmt.iso(focusDate)}"]`)?.focus()
  }, [focusDate, month])

  const first = startOfWeek(month, WEEK_OPTIONS)
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i))
  const weeks = Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7))
  const focusInMonth = isSameMonth(focusDate, month) ? focusDate : month

  const move = (next: Date) => {
    keyboardMove.current = true
    setFocusDate(next)
    if (!isSameMonth(next, month)) setMonth(startOfMonth(next))
  }

  const onKeyDown = (e: React.KeyboardEvent, day: Date) => {
    const map: Record<string, () => Date> = {
      ArrowLeft: () => addDays(day, -1),
      ArrowRight: () => addDays(day, 1),
      ArrowUp: () => addDays(day, -7),
      ArrowDown: () => addDays(day, 7),
      Home: () => startOfWeek(day, WEEK_OPTIONS),
      End: () => endOfWeek(day, WEEK_OPTIONS),
      PageUp: () => addMonths(day, -1),
      PageDown: () => addMonths(day, 1),
    }
    const fn = map[e.key]
    if (fn) {
      e.preventDefault()
      move(fn())
    }
  }

  return (
    <div className={cn('select-none', className)}>
      <div className="mb-2 flex items-center justify-between">
        <p id={titleId} className="pl-1 font-semibold text-ink" aria-live="polite">
          {fmt.month(month)}
        </p>
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => setMonth((m) => addMonths(m, -1))}
            className="rounded-md p-1.5 text-muted hover:bg-panel-3 hover:text-ink"
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setMonth((m) => addMonths(m, 1))}
            className="rounded-md p-1.5 text-muted hover:bg-panel-3 hover:text-ink"
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <div ref={grid} role="grid" aria-labelledby={titleId} className="text-center">
        <div role="row" className="grid grid-cols-7 pb-1">
          {WEEKDAYS.map((d) => (
            <span key={d} role="columnheader" className="text-[11px] font-medium text-faint">
              {d}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div
            key={fmt.iso(week[0] as Date)}
            role="row"
            className={cn(
              'grid grid-cols-7 rounded-lg',
              highlightWeek && isSameWeek(week[0] as Date, value, WEEK_OPTIONS) && 'bg-brand/12',
            )}
          >
            {week.map((day) => {
              const selected = isSameDay(day, value)
              const outside = !isSameMonth(day, month)
              const disabled = isDisabled?.(day) ?? false
              const iso = fmt.iso(day)
              return (
                <div key={iso} role="gridcell" aria-selected={selected} className="flex justify-center py-0.5">
                  <button
                    type="button"
                    data-day={iso}
                    tabIndex={isSameDay(day, focusInMonth) ? 0 : -1}
                    disabled={disabled}
                    onClick={() => onChange(day)}
                    onKeyDown={(e) => onKeyDown(e, day)}
                    aria-label={`${fmt.dayFull(day)}${isToday(day) ? ', today' : ''}${marked?.has(iso) ? ', has appointments' : ''}`}
                    aria-current={isToday(day) ? 'date' : undefined}
                    className={cn(
                      'relative flex size-8 items-center justify-center rounded-full text-xs font-medium transition-colors',
                      selected
                        ? 'bg-brand text-white shadow-[var(--shadow-brand)]'
                        : outside
                          ? 'text-faint hover:bg-panel-3'
                          : 'text-body hover:bg-panel-3 hover:text-ink',
                      !selected && isToday(day) && 'ring-1 ring-brand-soft text-ink',
                      disabled && 'cursor-not-allowed opacity-35 hover:bg-transparent',
                    )}
                  >
                    {day.getDate()}
                    {marked?.has(iso) && !selected && (
                      <span aria-hidden className="absolute bottom-0.5 size-1 rounded-full bg-brand-soft" />
                    )}
                  </button>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
