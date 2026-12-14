import { describe, expect, it } from 'vitest'
import { layoutColumn, snapMinutes, visibleHours } from './calendarLayout'
import { DEFAULT_OPENING_HOURS, weekHours } from '../data/seed'

const t = (id: string, start: number, end: number) => ({ id, start, end })

describe('layoutColumn', () => {
  it('gives non-overlapping items the full width', () => {
    const placed = layoutColumn([t('a', 540, 570), t('b', 570, 600)])
    expect(placed.map((p) => [p.item.id, p.lane, p.lanes])).toEqual([
      ['a', 0, 1],
      ['b', 0, 1],
    ])
  })

  it('puts overlapping items side by side and reuses free lanes', () => {
    // a 9:00-10:00, b 9:30-10:00, c 10:00-10:30 (separate), d 9:45-10:15 joins the first cluster
    const placed = layoutColumn([t('a', 540, 600), t('b', 570, 600), t('d', 585, 615), t('c', 600, 630)])
    const byId = Object.fromEntries(placed.map((p) => [p.item.id, p]))
    expect(byId.a).toMatchObject({ lane: 0, lanes: 3 })
    expect(byId.b).toMatchObject({ lane: 1, lanes: 3 })
    expect(byId.d).toMatchObject({ lane: 2, lanes: 3 })
    // c starts when a ends, but d is still running, so it stays in the cluster and takes lane 0
    expect(byId.c).toMatchObject({ lane: 0, lanes: 3 })
  })

  it('starts a new cluster once everything before has ended', () => {
    const placed = layoutColumn([t('a', 540, 600), t('b', 550, 600), t('c', 600, 630)])
    expect(placed.find((p) => p.item.id === 'c')).toMatchObject({ lane: 0, lanes: 1 })
  })
})

describe('visibleHours', () => {
  it('shows at least 08:00 to 18:00', () => {
    expect(visibleHours(DEFAULT_OPENING_HOURS)).toEqual({ start: 480, end: 1080 })
  })
  it('widens to the opening hours, rounded to whole hours', () => {
    const hours = weekHours({ 1: { start: '07:30', end: '19:15' } })
    expect(visibleHours(hours)).toEqual({ start: 420, end: 1200 })
  })
})

describe('snapMinutes', () => {
  it('rounds to the nearest step', () => {
    expect(snapMinutes(547, 15)).toBe(540)
    expect(snapMinutes(548, 15)).toBe(555)
  })
})
