import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'

/** Page numbers to show, with null standing for a gap: 1 2 3 ... 10 */
export function pageList(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages = new Set([1, 2, total, current - 1, current, current + 1])
  if (current <= 3) [3, 4].forEach((p) => pages.add(p))
  if (current >= total - 2) [total - 2, total - 3].forEach((p) => pages.add(p))
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)
  const out: (number | null)[] = []
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1]
    if (i > 0 && prev !== undefined && p - prev > 1) out.push(null)
    out.push(p)
  })
  return out
}

interface PaginationProps {
  page: number
  pageSize: number
  total: number
  onChange: (page: number) => void
  noun?: string
}

export function Pagination({ page, pageSize, total, onChange, noun = 'appointments' }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  const btn = 'flex size-8 items-center justify-center rounded-lg text-xs font-semibold transition-colors'

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-muted" aria-live="polite">
        Showing {from} to {to} of {total} {noun}
      </p>
      {pages > 1 && (
        <ul className="flex items-center gap-1">
          <li>
            <button
              type="button"
              className={cn(btn, 'text-muted hover:bg-panel-3 hover:text-ink disabled:opacity-40')}
              onClick={() => onChange(page - 1)}
              disabled={page === 1}
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" />
            </button>
          </li>
          {pageList(page, pages).map((p, i) =>
            p === null ? (
              <li key={`gap-${i}`} className="w-6 text-center text-xs text-faint" aria-hidden>
                ...
              </li>
            ) : (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => onChange(p)}
                  aria-current={p === page ? 'page' : undefined}
                  aria-label={`Page ${p}`}
                  className={cn(
                    btn,
                    p === page ? 'bg-brand text-white shadow-[var(--shadow-brand)]' : 'text-body hover:bg-panel-3 hover:text-ink',
                  )}
                >
                  {p}
                </button>
              </li>
            ),
          )}
          <li>
            <button
              type="button"
              className={cn(btn, 'text-muted hover:bg-panel-3 hover:text-ink disabled:opacity-40')}
              onClick={() => onChange(page + 1)}
              disabled={page === pages}
              aria-label="Next page"
            >
              <ChevronRight className="size-4" />
            </button>
          </li>
        </ul>
      )}
    </nav>
  )
}
