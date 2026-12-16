import type { TileColor } from '../../types'

/**
 * Service colours are stored by name (mint, lavender, ...) so saved data never
 * changes. The names map to muted tones in the theme tokens.
 */
export const SERVICE_STRIPE: Record<TileColor, string> = {
  mint: 'border-l-svc-mint',
  lavender: 'border-l-svc-lavender',
  lemon: 'border-l-svc-lemon',
  sky: 'border-l-svc-sky',
  peach: 'border-l-svc-peach',
  rose: 'border-l-svc-rose',
}

export const SERVICE_SWATCH: Record<TileColor, string> = {
  mint: 'bg-svc-mint',
  lavender: 'bg-svc-lavender',
  lemon: 'bg-svc-lemon',
  sky: 'bg-svc-sky',
  peach: 'bg-svc-peach',
  rose: 'bg-svc-rose',
}

export const SERVICE_COLOR_NAMES: Record<TileColor, string> = {
  mint: 'Sage',
  lavender: 'Violet',
  lemon: 'Ochre',
  sky: 'Slate blue',
  peach: 'Clay',
  rose: 'Rose',
}
