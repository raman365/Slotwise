import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { RotateCw, X } from 'lucide-react'
import { useData } from '../../state/DataContext'
import { Sidebar } from './Sidebar'
import { ShellContext } from './ShellContext'
import { SearchPalette } from './SearchPalette'
import { Skeleton } from '../ui/Skeleton'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'

export function PageSkeleton() {
  return (
    <div className="pt-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-7 w-52" />
      <Skeleton className="mt-2 h-4 w-72" />
      <div className="mt-8 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 rounded-[var(--radius-panel)]" />
        ))}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Skeleton className="h-96 rounded-[var(--radius-panel)]" />
        <Skeleton className="h-96 rounded-[var(--radius-panel)]" />
      </div>
    </div>
  )
}

export function AppShell() {
  const { status, error, refresh } = useData()
  const [navOpen, setNavOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const location = useLocation()

  useEffect(() => setNavOpen(false), [location.pathname])

  // "/" or Ctrl+K opens search from anywhere, unless the user is typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const typing = el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
      if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!navOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNavOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navOpen])

  const openNav = useCallback(() => setNavOpen(true), [])
  const openSearch = useCallback(() => setSearchOpen(true), [])
  const shell = useMemo(() => ({ openNav, openSearch }), [openNav, openSearch])

  const skipToContent = () => document.getElementById('main')?.focus()

  return (
    <ShellContext.Provider value={shell}>
      <button
        type="button"
        onClick={skipToContent}
        className="sr-only z-50 rounded-lg bg-brand px-3 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </button>
      <div className="flex min-h-dvh">
        <aside className="sticky top-0 hidden h-dvh w-[236px] shrink-0 border-r border-line-soft bg-night-2/70 lg:block">
          <Sidebar />
        </aside>

        {navOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="absolute inset-0 animate-fade-in bg-[#05041a]/70" onClick={() => setNavOpen(false)} aria-hidden />
            <aside className="relative h-full w-[272px] max-w-[85vw] animate-drawer-in border-r border-line bg-night-2 shadow-[var(--shadow-pop)]">
              <button
                type="button"
                onClick={() => setNavOpen(false)}
                className="absolute top-5 right-3 rounded-lg p-1.5 text-muted hover:bg-panel-3 hover:text-ink"
                aria-label="Close menu"
                autoFocus
              >
                <X className="size-5" />
              </button>
              <Sidebar onNavigate={() => setNavOpen(false)} />
            </aside>
          </div>
        )}

        <main id="main" tabIndex={-1} inert={navOpen} className="min-w-0 flex-1 px-4 pb-12 focus:outline-none sm:px-6 lg:px-8">
          {status === 'ready' && (
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          )}
          {status === 'loading' && <PageSkeleton />}
          {status === 'error' && (
            <EmptyState
              className="mt-24"
              icon={<RotateCw />}
              title="Could not load your data"
              description={error ?? 'Something went wrong while reading saved data.'}
              action={
                <Button variant="primary" onClick={() => void refresh()}>
                  Try again
                </Button>
              }
            />
          )}
        </main>
      </div>
      {status === 'ready' && <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />}
    </ShellContext.Provider>
  )
}
