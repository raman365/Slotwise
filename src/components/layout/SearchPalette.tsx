import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { CornerDownLeft, Search } from 'lucide-react'
import { useDb, useTerms } from '../../state/DataContext'
import { Dialog } from '../ui/Dialog'
import { Avatar } from '../ui/Avatar'
import { ServiceIcon } from '../ui/ServiceIcon'
import { navItems } from './nav'
import { cn } from '../../lib/cn'

interface Result {
  id: string
  group: string
  label: string
  detail?: string
  to: string
  leading: ReactNode
}

function matches(query: string, ...fields: string[]): boolean {
  const q = query.toLowerCase().trim()
  const digits = q.replace(/\D/g, '')
  return fields.some((f) => {
    const v = f.toLowerCase()
    return v.includes(q) || (digits.length >= 3 && v.replace(/\D/g, '').includes(digits))
  })
}

export function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const db = useDb()
  const terms = useTerms()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()

  const results = useMemo<Result[]>(() => {
    const q = query.trim()
    const pages: Result[] = navItems(terms)
      .filter((n) => !q || matches(q, n.label))
      .map((n) => ({
        id: `page:${n.to}`,
        group: 'Go to',
        label: n.label,
        to: n.to,
        leading: <n.icon className="size-4 text-muted" aria-hidden />,
      }))
    if (!q) return pages
    const people: Result[] = db.patients
      .filter((p) => matches(q, `${p.firstName} ${p.lastName}`, p.code, p.email, p.phone))
      .slice(0, 6)
      .map((p) => ({
        id: p.id,
        group: terms.people,
        label: `${p.firstName} ${p.lastName}`,
        detail: `#${p.code}, ${p.phone}`,
        to: `/patients/${p.id}`,
        leading: <Avatar name={`${p.firstName} ${p.lastName}`} seed={p.id} size="xs" />,
      }))
    const staff: Result[] = db.staff
      .filter((s) => matches(q, s.name, s.role))
      .slice(0, 4)
      .map((s) => ({
        id: s.id,
        group: 'Staff',
        label: s.name,
        detail: s.role,
        to: `/staff?id=${s.id}`,
        leading: <Avatar name={s.name} seed={s.id} size="xs" />,
      }))
    const services: Result[] = db.services
      .filter((s) => matches(q, s.name))
      .slice(0, 4)
      .map((s) => ({
        id: s.id,
        group: 'Services',
        label: s.name,
        detail: `${s.durationMin} minutes`,
        to: `/services?id=${s.id}`,
        leading: <ServiceIcon icon={s.icon} className="size-4 text-brand-soft" />,
      }))
    return [...people, ...staff, ...services, ...pages]
  }, [query, db.patients, db.staff, db.services, terms])

  const close = () => {
    setQuery('')
    setActive(0)
    onClose()
  }

  const go = (r: Result | undefined) => {
    if (!r) return
    navigate(r.to)
    close()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(results.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(results[active])
    }
  }

  let lastGroup = ''
  return (
    <Dialog open={open} onClose={close} title="Search" hideTitle placement="top" initialFocus={input} className="max-w-xl">
      <div className="flex items-center gap-3 border-b border-line-soft px-4">
        <Search className="size-4 shrink-0 text-muted" aria-hidden />
        <input
          ref={input}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
          aria-label={`Search ${terms.peopleLower}, staff, services and pages`}
          placeholder={`Search ${terms.peopleLower}, staff or services`}
          className="h-14 w-full bg-transparent text-[15px] text-ink placeholder:text-faint focus:outline-none"
        />
        <kbd className="hidden rounded-md border border-line px-1.5 py-0.5 text-[11px] text-muted sm:inline">Esc</kbd>
      </div>
      <ul id={listId} role="listbox" aria-label="Results" className="max-h-[52vh] overflow-y-auto p-2">
        {results.length === 0 && (
          <li className="px-3 py-8 text-center text-muted">
            Nothing matches "{query}". Try a name, a {terms.personLower} number like P1004, or a phone number.
          </li>
        )}
        {results.map((r, i) => {
          const header = r.group !== lastGroup ? r.group : null
          lastGroup = r.group
          return (
            <li key={r.id} role="presentation">
              {header && <p className="px-3 pt-2.5 pb-1 text-xs font-medium text-faint">{header}</p>}
              <div
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseMove={() => setActive(i)}
                onClick={() => go(r)}
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2',
                  i === active ? 'bg-brand/20 text-ink' : 'text-body',
                )}
              >
                <span className="flex size-6 items-center justify-center">{r.leading}</span>
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{r.label}</span>
                  {r.detail && <span className="ml-2 text-xs text-muted">{r.detail}</span>}
                </span>
                {i === active && <CornerDownLeft className="size-3.5 text-muted" aria-hidden />}
              </div>
            </li>
          )
        })}
      </ul>
    </Dialog>
  )
}
