/**
 * Named date ranges for filters ("This month", "Last 30 days"...). Shared by
 * the appointments table and Reports so both read the same way.
 */
import { addDays, endOfDay, endOfMonth, endOfWeek, format, isValid, parse, startOfDay, startOfMonth, startOfWeek, subDays, subMonths } from 'date-fns'
import { WEEK_OPTIONS } from './dates'
import type { DateRange } from './reports'

export type RangePreset =
  | 'today'
  | 'this_week'
  | 'next_7'
  | 'upcoming'
  | 'this_month'
  | 'last_month'
  | 'last_7'
  | 'last_14'
  | 'last_30'
  | 'last_90'
  | 'all'
  | 'custom'

export const PRESET_LABELS: Record<RangePreset, string> = {
  today: 'Today',
  this_week: 'This week',
  next_7: 'Next 7 days',
  upcoming: 'Today onwards',
  this_month: 'This month',
  last_month: 'Last month',
  last_7: 'Last 7 days',
  last_14: 'Last 14 days',
  last_30: 'Last 30 days',
  last_90: 'Last 90 days',
  all: 'All dates',
  custom: 'Custom range',
}

/** Open-ended ranges use null for the missing side. */
export interface OpenRange {
  start: Date | null
  end: Date | null
}

export function presetRange(preset: Exclude<RangePreset, 'custom'>, now: Date): OpenRange {
  const today = startOfDay(now)
  switch (preset) {
    case 'today':
      return { start: today, end: endOfDay(now) }
    case 'this_week':
      return { start: startOfWeek(now, WEEK_OPTIONS), end: endOfWeek(now, WEEK_OPTIONS) }
    case 'next_7':
      return { start: today, end: endOfDay(addDays(now, 6)) }
    case 'upcoming':
      return { start: today, end: null }
    case 'this_month':
      return { start: startOfMonth(now), end: endOfMonth(now) }
    case 'last_month': {
      const m = subMonths(now, 1)
      return { start: startOfMonth(m), end: endOfMonth(m) }
    }
    case 'last_7':
      return { start: startOfDay(subDays(now, 6)), end: endOfDay(now) }
    case 'last_14':
      return { start: startOfDay(subDays(now, 13)), end: endOfDay(now) }
    case 'last_30':
      return { start: startOfDay(subDays(now, 29)), end: endOfDay(now) }
    case 'last_90':
      return { start: startOfDay(subDays(now, 89)), end: endOfDay(now) }
    case 'all':
      return { start: null, end: null }
  }
}

/** yyyy-MM-dd for URLs. */
export function toParam(d: Date): string {
  return format(d, 'yyyy-MM-dd')
}

export function fromParam(value: string | null): Date | null {
  if (!value) return null
  const d = parse(value, 'yyyy-MM-dd', new Date())
  return isValid(d) ? d : null
}

export function isPreset(value: string | null, allowed: readonly RangePreset[]): value is RangePreset {
  return value !== null && (allowed as readonly string[]).includes(value)
}

/** Resolve a preset or custom from/to into a closed DateRange when both ends exist. */
export function closedRange(r: OpenRange): DateRange | null {
  return r.start && r.end ? { start: r.start, end: r.end } : null
}
