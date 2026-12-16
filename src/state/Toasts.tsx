import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { cn } from '../lib/cn'

type Tone = 'success' | 'error' | 'info'

export interface ToastOptions {
  /** One follow-up action, such as Undo. */
  action?: { label: string; onClick: () => void }
}

interface Toast extends ToastOptions {
  id: number
  tone: Tone
  title: string
  description?: string
}

type Show = (title: string, description?: string, options?: ToastOptions) => void

interface ToastApi {
  success: Show
  error: Show
  info: Show
}

const ToastContext = createContext<ToastApi | null>(null)

const ICONS = { success: CircleCheck, error: CircleAlert, info: Info } as const
const TONE_CLASS: Record<Tone, string> = {
  success: 'text-good',
  error: 'text-bad',
  info: 'text-muted',
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), [])

  const push = useCallback(
    (tone: Tone, title: string, description?: string, options?: ToastOptions) => {
      const id = nextId.current++
      setToasts((list) => [...list.slice(-3), { id, tone, title, description, ...options }])
      const life = tone === 'error' ? 7000 : options?.action ? 6500 : 4000
      window.setTimeout(() => dismiss(id), life)
    },
    [dismiss],
  )

  const api = useMemo<ToastApi>(
    () => ({
      success: (t, d, o) => push('success', t, d, o),
      error: (t, d, o) => push('error', t, d, o),
      info: (t, d, o) => push('info', t, d, o),
    }),
    [push],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-3 bottom-3 z-[70] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5"
        role="region"
        aria-label="Notifications"
        aria-live="polite"
      >
        {toasts.map((t) => {
          const Icon = ICONS[t.tone]
          return (
            <div
              key={t.id}
              className="pointer-events-auto flex w-full max-w-sm animate-toast-in items-start gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-[var(--shadow-pop)]"
            >
              <Icon className={cn('mt-0.5 size-4 shrink-0', TONE_CLASS[t.tone])} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{t.title}</p>
                {t.description && <p className="mt-0.5 text-muted">{t.description}</p>}
              </div>
              {t.action && (
                <button
                  type="button"
                  onClick={() => {
                    t.action?.onClick()
                    dismiss(t.id)
                  }}
                  className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent hover:bg-surface-2 hover:text-accent-hover"
                >
                  {t.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="-mr-1 rounded-md p-1 text-muted hover:bg-surface-2 hover:text-ink"
                aria-label="Dismiss notification"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
