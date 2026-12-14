import { useEffect } from 'react'
import { Hammer } from 'lucide-react'
import { useData } from '../state/DataContext'
import { Logo } from '../components/layout/Logo'
import { Panel } from '../components/ui/Panel'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'

/** Public online booking page: no sidebar, no admin controls. */
export default function PublicBookingPage() {
  const { db, status } = useData()
  useEffect(() => {
    document.title = db ? `Book online | ${db.settings.businessName}` : 'Book online'
  }, [db])

  return (
    <div className="mx-auto flex min-h-dvh max-w-4xl flex-col px-4 py-6 sm:px-6">
      <header className="flex items-center justify-between">
        <Logo subtitle="Online booking" />
        {db && <p className="text-right text-xs text-muted">{db.settings.businessName}</p>}
      </header>
      <main className="mt-8 flex-1">
        {status !== 'ready' ? (
          <Skeleton className="h-96 rounded-[var(--radius-panel)]" />
        ) : (
          <Panel>
            <EmptyState
              className="py-20"
              icon={<Hammer />}
              title="Online booking is next on the build list"
              description="The four-step booking wizard arrives in phase 4 and will live on this page."
            />
          </Panel>
        )}
      </main>
    </div>
  )
}
