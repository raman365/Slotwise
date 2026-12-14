import { describe, expect, it } from 'vitest'
import { canTransition, nextStatusesAt } from './status'

const now = new Date('2026-12-14T10:00:00')

describe('status flow', () => {
  it('follows Pending, Scheduled or Confirmed, In Progress, Completed', () => {
    expect(canTransition('pending', 'confirmed')).toBe(true)
    expect(canTransition('confirmed', 'in_progress')).toBe(true)
    expect(canTransition('in_progress', 'completed')).toBe(true)
    expect(canTransition('completed', 'cancelled')).toBe(false)
    expect(canTransition('cancelled', 'confirmed')).toBe(false)
    expect(canTransition('pending', 'completed')).toBe(false)
  })

  it('only offers check in close to the start, and no show once it has started', () => {
    const tomorrow = { status: 'confirmed' as const, start: '2026-12-15T10:00:00' }
    expect(nextStatusesAt(tomorrow, now)).toEqual(['cancelled'])
    const soon = { status: 'confirmed' as const, start: '2026-12-14T10:30:00' }
    expect(nextStatusesAt(soon, now)).toEqual(['in_progress', 'cancelled'])
    const started = { status: 'scheduled' as const, start: '2026-12-14T09:50:00' }
    expect(nextStatusesAt(started, now)).toEqual(['confirmed', 'in_progress', 'cancelled', 'no_show'])
  })
})
