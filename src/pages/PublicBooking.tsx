import { useEffect } from 'react'
import { Clock3, MapPin, ShieldCheck } from 'lucide-react'
import { useData } from '../state/DataContext'
import { WEEKDAYS } from '../types'
import { Logo } from '../components/layout/Logo'
import { Skeleton } from '../components/ui/Skeleton'
import { EmptyState } from '../components/ui/EmptyState'
import { Button } from '../components/ui/Button'
import { BookingWizard } from '../components/booking/BookingWizard'

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** Public online booking page: no sidebar, no admin controls. */
export default function PublicBookingPage() {
  const { db, status, refresh } = useData()
  useEffect(() => {
    document.title = db ? `Book online | ${db.settings.businessName}` : 'Book online'
  }, [db])

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 py-5 sm:px-6">
      <header className="flex items-center justify-between gap-4">
        <Logo subtitle="Online Booking" />
        {db && (
          <p className="flex items-center gap-1.5 text-right text-xs text-muted">
            <ShieldCheck className="size-4 text-good" aria-hidden />
            {db.settings.businessName}
          </p>
        )}
      </header>

      <main className="mt-8 flex-1" id="main">
        <div className="mb-6">
          <p className="text-xs font-semibold tracking-wide text-brand-soft uppercase">Online Booking</p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.02em] sm:text-3xl">Book an appointment</h1>
          <p className="mt-1.5 max-w-xl text-muted">
            Choose a service, pick a time that suits you and send your request. We confirm every booking by email.
          </p>
        </div>
        {status === 'loading' && <Skeleton className="h-[28rem] rounded-[var(--radius-panel)]" />}
        {status === 'error' && (
          <div className="panel">
            <EmptyState
              title="Booking is not available right now"
              description="Please try again in a moment."
              icon={<Clock3 />}
              action={<Button onClick={() => void refresh()}>Try again</Button>}
            />
          </div>
        )}
        {status === 'ready' && <BookingWizard mode="public" />}
      </main>

      {db && (
        <footer className="mt-10 grid gap-4 border-t border-line-soft pt-6 text-xs text-muted sm:grid-cols-2">
          <div>
            <p className="flex items-center gap-1.5 font-semibold text-body">
              <Clock3 className="size-4 text-brand-soft" aria-hidden /> Opening hours
            </p>
            <dl className="mt-2 grid max-w-xs grid-cols-[6rem_1fr] gap-y-0.5">
              {WEEKDAYS.map((d) => {
                const h = db.settings.openingHours[d]
                return (
                  <div key={d} className="contents">
                    <dt>{DAY_NAMES[d - 1]}</dt>
                    <dd className="text-body">{h ? `${h.start} to ${h.end}` : 'Closed'}</dd>
                  </div>
                )
              })}
            </dl>
          </div>
          <div className="sm:text-right">
            <p className="flex items-center gap-1.5 font-semibold text-body sm:justify-end">
              <MapPin className="size-4 text-brand-soft" aria-hidden /> {db.settings.businessName}
            </p>
            <p className="mt-2">Powered by Slotwise. Demo data only, no real bookings are made.</p>
          </div>
        </footer>
      )}
    </div>
  )
}
