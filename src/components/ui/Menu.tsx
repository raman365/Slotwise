import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { cn } from '../../lib/cn'

export interface MenuItem {
  label: string
  icon?: ReactNode
  onSelect?: () => void
  /** Navigate instead of calling onSelect. */
  to?: string
  danger?: boolean
  /** Draw a divider above this item. */
  separated?: boolean
}

interface MenuProps {
  /** Accessible name of the trigger, e.g. "Actions for Harry Ward". */
  label: string
  trigger: ReactNode
  items: MenuItem[]
  triggerClassName?: string
}

/**
 * Dropdown menu rendered in a portal so table scroll containers do not clip it.
 * Arrow keys move between items, Home and End jump, Escape closes and returns focus.
 */
export function Menu({ label, trigger, items, triggerClassName }: MenuProps) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; right: number; up: boolean } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const menuId = useId()

  const close = (refocus = true) => {
    setOpen(false)
    setPos(null)
    if (refocus) button.current?.focus()
  }

  const place = useCallback(() => {
    if (!button.current) return
    const r = button.current.getBoundingClientRect()
    if (r.bottom < 0 || r.top > window.innerHeight) {
      setOpen(false)
      setPos(null)
      return
    }
    const height = items.length * 36 + 12
    const up = r.bottom + height > window.innerHeight - 8 && r.top > height
    setPos({ top: up ? r.top - height - 4 : r.bottom + 4, right: window.innerWidth - r.right, up })
  }, [items.length])

  useLayoutEffect(() => {
    if (open) place()
  }, [open, place])

  const placed = pos !== null
  useEffect(() => {
    if (!open || !placed) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const onPointer = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) close(false)
    }
    // Follow the button when the page scrolls; close once it is off screen.
    const onScroll = () => place()
    document.addEventListener('pointerdown', onPointer)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, placed, place])

  const onKeyDown = (e: React.KeyboardEvent) => {
    const all = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
    const i = all.indexOf(document.activeElement as HTMLElement)
    const focus = (n: number) => all[(n + all.length) % all.length]?.focus()
    if (e.key === 'ArrowDown') (e.preventDefault(), focus(i + 1))
    else if (e.key === 'ArrowUp') (e.preventDefault(), focus(i - 1))
    else if (e.key === 'Home') (e.preventDefault(), focus(0))
    else if (e.key === 'End') (e.preventDefault(), focus(all.length - 1))
    else if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), close())
    else if (e.key === 'Tab') close(false)
  }

  const select = (item: MenuItem) => {
    close()
    if (item.to) navigate(item.to)
    else item.onSelect?.()
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault()
            setOpen(true)
          }
        }}
        className={cn(
          'flex size-8 items-center justify-center rounded-lg [&_svg]:size-4',
          // A custom trigger style replaces the default colours rather than fighting them.
          triggerClassName ?? cn('text-muted hover:bg-panel-3 hover:text-ink', open && 'bg-panel-3 text-ink'),
        )}
      >
        {trigger}
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menu}
            id={menuId}
            role="menu"
            aria-label={label}
            onKeyDown={onKeyDown}
            style={{ top: pos.top, right: pos.right }}
            className="fixed z-[65] min-w-48 animate-pop-in rounded-xl border border-line bg-panel-2 p-1.5 shadow-[var(--shadow-pop)]"
          >
            {items.map((item) => (
              <div key={item.label}>
                {item.separated && <div className="my-1 border-t border-line-soft" role="separator" />}
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => select(item)}
                  className={cn(
                    'flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] focus:outline-none [&_svg]:size-4 [&_svg]:shrink-0',
                    item.danger
                      ? 'text-bad hover:bg-st-cancelled/15 focus:bg-st-cancelled/15'
                      : 'text-body hover:bg-panel-3 hover:text-ink focus:bg-panel-3 focus:text-ink',
                  )}
                >
                  <span className={cn(!item.danger && 'text-muted')}>{item.icon}</span>
                  {item.label}
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
