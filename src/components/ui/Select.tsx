import { forwardRef, type ReactNode, type SelectHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Icon shown inside the field on the left. */
  icon?: ReactNode
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, children, icon, ...rest },
  ref,
) {
  return (
    <span className={cn('relative inline-flex', className)}>
      {icon && (
        <span className="pointer-events-none absolute top-1/2 left-3 z-10 -translate-y-1/2 text-muted [&_svg]:size-4" aria-hidden>
          {icon}
        </span>
      )}
      <select
        ref={ref}
        className={cn('field cursor-pointer appearance-none pr-8 disabled:cursor-not-allowed disabled:opacity-60', icon ? 'pl-9' : undefined)}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
    </span>
  )
})
