import { useEffect, useRef, type RefObject } from 'react'

/** Open popovers, innermost last, so Escape closes one layer at a time. */
const stack: symbol[] = []

/** Close something when the user clicks outside `ref` or presses Escape. */
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    const token = Symbol('popover')
    stack.push(token)
    const onPointer = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) closeRef.current()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || stack[stack.length - 1] !== token) return
      // Capture phase, so Escape closes only this popover and not the panel or dialog around it.
      e.stopPropagation()
      closeRef.current()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey, true)
    return () => {
      stack.splice(stack.indexOf(token), 1)
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [ref, open])
}
