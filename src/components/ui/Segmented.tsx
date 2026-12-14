import { cn } from '../../lib/cn'

interface SegmentedProps<T extends string> {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
  label: string
  size?: 'sm' | 'md'
  className?: string
}

/** A compact toggle group such as Day / Week / Month. */
export function Segmented<T extends string>({ value, onChange, options, label, size = 'md', className }: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('inline-flex shrink-0 rounded-[var(--radius-control)] border border-line bg-night-2/80 p-0.5', className)}
    >
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'rounded-[7px] font-semibold transition-colors',
              size === 'sm' ? 'h-6 px-2.5 text-[11px]' : 'h-7 px-3.5 text-xs',
              active ? 'bg-brand text-white shadow-[var(--shadow-brand)]' : 'text-muted hover:text-ink',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
