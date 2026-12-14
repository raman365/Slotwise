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
      <NavLink to="/" onClick={onNavigate} className="mb-7 ml-1.5 self-start rounded-lg" aria-label="Slotwise dashboard">
        <Logo />
      </NavLink>

      <nav aria-label="Main" className="flex-1">
        <ul className="space-y-1">
          {items.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'group flex h-10 items-center gap-3 rounded-[10px] px-3 text-[13.5px] font-medium transition-colors',
                    isActive
                      ? 'bg-brand text-white shadow-[0_10px_26px_-12px_rgb(123_77_255/0.95)]'
                      : 'text-muted hover:bg-panel-2 hover:text-ink',
                  )
                }
              >
                <Icon className="size-[18px] shrink-0" strokeWidth={1.8} aria-hidden />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-6 rounded-xl border border-line-soft bg-panel/80 p-3.5">
        <div className="flex items-center gap-2 text-ink">
          <Globe className="size-4 text-brand-soft" aria-hidden />
          <p className="text-[13px] font-semibold">Online booking</p>
        </div>
        <p className="mt-1 text-xs text-muted">
          {terms.people} book themselves in from your public page.
        </p>
        <a
          href={bookingUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-soft hover:text-ink"
        >
          Open booking page
          <ExternalLink className="size-3.5" aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </div>
      {db && <p className="mt-3 truncate px-1.5 text-[11px] text-faint">{db.settings.businessName}</p>}
    </div>
  )
}
