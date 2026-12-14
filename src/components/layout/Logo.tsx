import { useId } from 'react'
import { cn } from '../../lib/cn'

/**
 * Slotwise mark: two booked slots offset against two open ones, read as an
 * "S" running from top left to bottom right.
 */
export function LogoMark({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="2" y1="4" x2="30" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#B59CFF" />
          <stop offset="0.55" stopColor="#7B4DFF" />
          <stop offset="1" stopColor="#3D6BFF" />
        </linearGradient>
      </defs>
      <rect x="2" y="6" width="18" height="8" rx="4" fill={`url(#${id})`} />
      <circle cx="26" cy="10" r="4" fill={`url(#${id})`} opacity="0.55" />
      <circle cx="6" cy="22" r="4" fill={`url(#${id})`} opacity="0.55" />
      <rect x="12" y="18" width="18" height="8" rx="4" fill={`url(#${id})`} />
    </svg>
  )
}

export function Logo({ subtitle = 'Scheduling', className }: { subtitle?: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className="size-9" />
      <span className="flex flex-col leading-none">
        <span className="text-[17px] font-bold tracking-[-0.02em] text-ink">Slotwise</span>
        <span className="mt-1 text-[11px] font-medium text-muted">{subtitle}</span>
      </span>
    </span>
  )
}
