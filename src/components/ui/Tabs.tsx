import { useId, useRef } from 'react'
import { cn } from '../../lib/cn'

interface TabsProps<T extends string> {
  value: T
  onChange: (value: T) => void
  tabs: { value: T; label: string; count?: number }[]
  label: string
  /** Prefix for tab and panel ids, so panels can reference their tab. */
  idPrefix?: string
  className?: string
}

export function tabIds(prefix: string, value: string) {
  return { tab: `${prefix}-tab-${value}`, panel: `${prefix}-panel-${value}` }
}

/** Underlined tabs with arrow-key navigation (automatic activation). */
export function Tabs<T extends string>({ value, onChange, tabs, label, idPrefix, className }: TabsProps<T>) {
  const fallback = useId()
  const prefix = idPrefix ?? fallback
  const list = useRef<HTMLDivElement>(null)

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    let next = -1
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    if (next === -1) return
    e.preventDefault()
    const t = tabs[next]
    if (!t) return
    onChange(t.value)
    list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return (
    <div ref={list} role="tablist" aria-label={label} className={cn('flex gap-5 border-b border-line-soft', className)}>
      {tabs.map((t, i) => {
        const active = t.value === value
        const ids = tabIds(prefix, t.value)
        return (
          <button
            key={t.value}
            id={ids.tab}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={ids.panel}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              '-mb-px flex items-center gap-1.5 border-b-2 pt-1 pb-2.5 text-[13px] font-semibold transition-colors',
              active ? 'border-brand-soft text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={cn('rounded-full px-1.5 text-[11px] leading-[18px]', active ? 'bg-brand text-white' : 'bg-panel-3 text-muted')}>
                {t.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
