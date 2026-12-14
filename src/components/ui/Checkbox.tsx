import { forwardRef, useEffect, useImperativeHandle, useRef, type InputHTMLAttributes } from 'react'
import { Check, Minus } from 'lucide-react'
import { cn } from '../../lib/cn'

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  indeterminate?: boolean
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { indeterminate = false, className, ...rest },
  ref,
) {
  const inner = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => inner.current as HTMLInputElement)
  useEffect(() => {
    if (inner.current) inner.current.indeterminate = indeterminate
  }, [indeterminate])

  return (
    <span className={cn('relative inline-flex size-[18px] shrink-0', className)}>
      <input
        ref={inner}
        type="checkbox"
        className={cn(
          'peer size-[18px] cursor-pointer appearance-none rounded-[5px] border border-line-strong bg-night-2 transition-colors',
          'hover:border-brand-soft checked:border-brand checked:bg-brand indeterminate:border-brand indeterminate:bg-brand',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-soft disabled:cursor-not-allowed disabled:opacity-50',
        )}
        {...rest}
      />
      {indeterminate ? (
        <Minus className="pointer-events-none absolute inset-0 m-auto size-3 text-white" strokeWidth={3} aria-hidden />
      ) : (
        <Check
          className="pointer-events-none absolute inset-0 m-auto hidden size-3 text-white peer-checked:block"
          strokeWidth={3}
          aria-hidden
        />
      )}
    </span>
  )
})
