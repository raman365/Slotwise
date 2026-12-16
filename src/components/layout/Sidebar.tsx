import { NavLink } from 'react-router'
import { ExternalLink, Globe } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useData, useTerms } from '../../state/DataContext'
import { Logo } from './Logo'
import { navItems } from './nav'

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const terms = useTerms()
  const { db } = useData()
  const items = navItems(terms)
  const bookingUrl = `${window.location.pathname}#/book`

  return (
    <div className="flex h-full flex-col px-3.5 pt-5 pb-4">
      <NavLink to="/" onClick={onNavigate} className="mb-6 ml-2 self-start rounded-md" aria-label="Slotwise dashboard">
        <Logo />
      </NavLink>

      <nav aria-label="Main" className="flex-1">
        <ul className="space-y-0.5">
          {items.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex h-9 items-center gap-3 rounded-[var(--radius-control)] px-2.5 text-[13.5px] transition-colors',
                    isActive
                      ? 'bg-surface-3 font-medium text-accent'
                      : 'text-muted hover:bg-surface-2 hover:text-ink',
                  )
                }
              >
                <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-6 rounded-[var(--radius-panel)] border border-line p-3">
        <div className="flex items-center gap-2 text-ink">
          <Globe className="size-4 text-muted" aria-hidden />
          <p className="text-[13px] font-medium">Online booking</p>
        </div>
        <p className="mt-1 text-xs text-muted">
          {terms.people} book themselves in from your public page.
        </p>
        <a
          href={bookingUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-hover hover:underline"
        >
          Open booking page
          <ExternalLink className="size-3.5" aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
      {db && <p className="mt-3 truncate px-1.5 text-[11px] text-muted">{db.settings.businessName}</p>}
    </div>
  )
}
