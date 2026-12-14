import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { ExternalLink, Settings } from 'lucide-react'
import { useDb } from '../../state/DataContext'
import { useDismiss } from '../../hooks/useDismiss'
import { Avatar } from '../ui/Avatar'

export function UserMenu() {
  const db = useDb()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useDismiss(root, open, () => setOpen(false))
  const name = db.settings.currentUser

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Account: ${name}`}
        className="rounded-full ring-2 ring-transparent transition hover:ring-line-strong"
      >
        <Avatar name={name} size="md" active />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-60 animate-pop-in overflow-hidden rounded-xl border border-line bg-panel-2 py-1 shadow-[var(--shadow-pop)]">
          <div className="px-4 py-3">
            <p className="font-semibold text-ink">{name}</p>
            <p className="text-xs text-muted">Practice manager, {db.settings.businessName}</p>
          </div>
          <div className="border-t border-line-soft py-1">
            <Link
              to="/settings"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-body hover:bg-panel-3 hover:text-ink"
            >
              <Settings className="size-4 text-muted" aria-hidden />
              Settings
            </Link>
            <a
              href={`${window.location.pathname}#/book`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2.5 px-4 py-2 text-body hover:bg-panel-3 hover:text-ink"
            >
              <ExternalLink className="size-4 text-muted" aria-hidden />
              Open booking page
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
