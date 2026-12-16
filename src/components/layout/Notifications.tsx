import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Bell, Globe } from 'lucide-react'
import { addMinutes } from 'date-fns'
import { useDb, useLookups } from '../../state/DataContext'
import { useDismiss } from '../../hooks/useDismiss'
import { useNow } from '../../hooks/useNow'
import { fmt } from '../../lib/dates'
import { StatusPill } from '../ui/StatusPill'

/** Bell menu: online requests waiting for approval, and who is due in the next hour. */
export function Notifications() {
  const db = useDb()
  const { patientById, serviceById, staffById } = useLookups()
  const now = useNow()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useDismiss(root, open, () => setOpen(false))

  const { pending, soon } = useMemo(() => {
    const t = now.getTime()
    const hour = addMinutes(now, 60).getTime()
    const upcoming = db.appointments.filter((a) => Date.parse(a.start) > t)
    return {
      pending: upcoming.filter((a) => a.status === 'pending').sort((a, b) => a.start.localeCompare(b.start)),
      soon: upcoming
        .filter((a) => Date.parse(a.start) <= hour && (a.status === 'confirmed' || a.status === 'scheduled'))
        .sort((a, b) => a.start.localeCompare(b.start)),
    }
  }, [db.appointments, now])

  const count = pending.length + soon.length

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={count ? `Notifications, ${count} new` : 'Notifications'}
        className="relative flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
      >
        <Bell className="size-[18px]" />
        {count > 0 && (
          <span className="absolute top-1.5 right-1.5 flex size-2.5 items-center justify-center rounded-full bg-st-pending ring-2 ring-canvas" />
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(22rem,calc(100vw-1.5rem))] animate-pop-in overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-pop)]">
          <div className="border-b border-line-soft px-4 py-3">
            <p className="font-medium text-ink">Notifications</p>
          </div>
          <div className="max-h-[60vh] overflow-y-auto py-1">
            {count === 0 && <p className="px-4 py-6 text-center text-muted">Nothing needs your attention right now.</p>}
            {soon.length > 0 && <p className="px-4 pt-2 pb-1 text-xs font-medium text-muted">Due in the next hour</p>}
            {soon.map((a) => (
              <Link
                key={a.id}
                to={`/calendar?date=${fmt.iso(a.start)}&appointment=${a.id}`}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 px-4 py-2 hover:bg-surface-2"
              >
                <span className="w-11 shrink-0 font-medium text-ink">{fmt.time(a.start)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink">
                    {patientById.get(a.patientId)?.firstName} {patientById.get(a.patientId)?.lastName}
                  </span>
                  <span className="block truncate text-xs text-muted">{staffById.get(a.staffId)?.name}</span>
                </span>
                <StatusPill status={a.status} />
              </Link>
            ))}
            {pending.length > 0 && (
              <p className="px-4 pt-3 pb-1 text-xs font-medium text-muted">Online requests to approve</p>
            )}
            {pending.slice(0, 5).map((a) => (
              <Link
                key={a.id}
                to={`/appointments?status=pending&range=upcoming`}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 px-4 py-2 hover:bg-surface-2"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-st-pending/15 text-st-pending">
                  <Globe className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ink">
                    {patientById.get(a.patientId)?.firstName} {patientById.get(a.patientId)?.lastName}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {serviceById.get(a.serviceId)?.name}, {fmt.dayTime(a.start)}
                  </span>
                </span>
              </Link>
            ))}
            {pending.length > 5 && (
              <Link
                to="/appointments?status=pending&range=upcoming"
                onClick={() => setOpen(false)}
                className="block px-4 py-2.5 text-xs font-medium text-accent hover:text-accent-hover hover:underline"
              >
                Review all {pending.length} requests
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
