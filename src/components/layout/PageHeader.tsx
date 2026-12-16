import { useEffect, type ReactNode } from 'react'
import { Menu, Search } from 'lucide-react'
import { useShell } from './ShellContext'
import { Notifications } from './Notifications'
import { UserMenu } from './UserMenu'

interface PageHeaderProps {
  title: string
  subtitle?: ReactNode
  /** Page-level actions shown on the row below the title, aligned right (e.g. New Appointment). */
  actions?: ReactNode
  /** Controls shown on the row below the title, aligned left (filters, view switches). */
  toolbar?: ReactNode
}

/**
 * The top bar of every admin page: title on the left, search, notifications
 * and the signed-in user on the right, with an optional toolbar row underneath.
 */
export function PageHeader({ title, subtitle, actions, toolbar }: PageHeaderProps) {
  const { openNav, openSearch } = useShell()

  useEffect(() => {
    document.title = `${title} | Slotwise`
  }, [title])

  return (
    <header className="pt-4 pb-4 lg:pt-6">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={openNav}
          className="-ml-1 rounded-md p-2 text-muted hover:bg-surface-2 hover:text-ink lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="size-5" />
        </button>
        <div className="min-w-0 flex-1 pt-0.5">
          <h1 className="text-xl leading-tight font-semibold tracking-[-0.01em] text-balance sm:truncate lg:text-[22px]">{title}</h1>
          {subtitle && <p className="mt-1 text-[13px] text-muted">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={openSearch}
            className="flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
            aria-label="Search (press /)"
            title="Search (press /)"
          >
            <Search className="size-[18px]" />
          </button>
          <Notifications />
          <UserMenu />
        </div>
      </div>
      {(toolbar || actions) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {toolbar && <div className="flex min-w-0 grow flex-wrap items-center gap-2">{toolbar}</div>}
          {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
    </header>
  )
}
