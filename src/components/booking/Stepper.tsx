import { Check } from 'lucide-react'
import { cn } from '../../lib/cn'

interface StepperProps {
  steps: string[]
  /** Zero-based index of the current step. */
  current: number
  /** Steps before `current` can be revisited. */
  onSelect?: (index: number) => void
  className?: string
}

/** Numbered progress steps joined by a line, as in "1 Service, 2 Doctor, 3 Date & Time, 4 Confirm". */
export function Stepper({ steps, current, onSelect, className }: StepperProps) {
  return (
    <nav aria-label="Booking progress" className={className}>
      <ol className="flex items-start">
        {steps.map((label, i) => {
          const done = i < current
          const active = i === current
          const clickable = done && onSelect
          const dot = (
            <>
              <span
                className={cn(
                  'relative z-10 flex size-8 items-center justify-center rounded-full border-2 text-[13px] font-bold transition-colors',
                  active && 'border-brand-soft bg-brand text-white shadow-[0_0_0_4px_rgb(123_77_255/0.22),0_0_18px_rgb(123_77_255/0.6)]',
                  done && 'border-brand bg-brand/25 text-brand-soft',
                  !active && !done && 'border-line-strong bg-night-2 text-muted',
                )}
              >
                {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : i + 1}
              </span>
              <span
                className={cn(
                  'mt-2 text-center text-[11px] font-semibold sm:text-xs',
                  active ? 'text-ink' : done ? 'text-body' : 'text-faint',
                )}
              >
                {label}
              </span>
              <span className="sr-only">{done ? ', done' : active ? ', current step' : ''}</span>
            </>
          )
          return (
            <li key={label} className="relative flex flex-1 flex-col items-center" aria-current={active ? 'step' : undefined}>
              {i > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-4 right-1/2 h-0.5 w-full -translate-y-1/2',
                    i <= current ? 'bg-gradient-to-r from-brand to-brand-soft' : 'bg-line',
                  )}
                />
              )}
              {clickable ? (
                <button type="button" onClick={() => onSelect(i)} className="flex flex-col items-center rounded-lg" aria-label={`Back to ${label}`}>
                  {dot}
                </button>
              ) : (
                <span className="flex flex-col items-center">{dot}</span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
