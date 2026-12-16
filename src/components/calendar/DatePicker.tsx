import { useRef, useState } from 'react'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { useDismiss } from '../../hooks/useDismiss'
import { fmt } from '../../lib/dates'
import { cn } from '../../lib/cn'
import { MiniCalendar } from './MiniCalendar'

interface DatePickerProps {
  value: Date
  onChange: (date: Date) => void
  isDisabled?: (date: Date) => boolean
  disabled?: boolean
  id?: string
  'aria-describedby'?: string
  className?: string
}

/** A field that shows the date in en-GB format and opens a month calendar. */
export function DatePicker({ value, onChange, isDisabled, disabled, id, className, ...aria }: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useDismiss(root, open, () => setOpen(false))

  return (
    <div ref={root} className={cn('relative', className)}>
      <button
        ref={button}
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-describedby={aria['aria-describedby']}
        className="field flex items-center gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60"
      >
        <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="flex-1 truncate">{fmt.dayWithYear(value)}</span>
        <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Choose a date"
          className="absolute left-0 z-30 mt-1.5 w-[17rem] animate-pop-in rounded-lg border border-line bg-surface p-3 shadow-[var(--shadow-pop)]"
        >
          <MiniCalendar
            value={value}
            isDisabled={isDisabled}
            onChange={(d) => {
              onChange(d)
              setOpen(false)
              button.current?.focus()
            }}
          />
        </div>
      )}
    </div>
  )
}
