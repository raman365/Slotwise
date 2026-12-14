import { cn } from '../../lib/cn'

const TINTS = [
  'bg-[#2e2575] text-[#d4cbff]',
  'bg-[#1f3274] text-[#c9d8ff]',
  'bg-[#3a2366] text-[#ecc9ff]',
  'bg-[#173f4f] text-[#b8ecf2]',
  'bg-[#46284f] text-[#ffc9e6]',
  'bg-[#353150] text-[#dcd8f0]',
]

function hash(value: string): number {
  let h = 0
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** "Dr Amara Okafor" -> "AO" */
export function initials(name: string): string {
  const parts = name
    .replace(/^(Dr|Mr|Mrs|Ms|Miss|Prof)\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : ''
  return (first + last).toUpperCase()
}

interface AvatarProps {
  name: string
  /** Stable key for the tint; defaults to the name. */
  seed?: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  active?: boolean
  className?: string
}

const SIZES = {
  xs: 'size-6 text-[10px]',
  sm: 'size-8 text-[11px]',
  md: 'size-9 text-xs',
  lg: 'size-12 text-base',
}

export function Avatar({ name, seed, size = 'sm', active, className }: AvatarProps) {
  const tint = active ? 'bg-brand text-white' : TINTS[hash(seed ?? name) % TINTS.length]
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-wide',
        SIZES[size],
        tint,
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}
