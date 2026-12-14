/**
 * Layout maths for the hand-built calendar grid. Pure, so it is unit tested.
 */
import type { WeekHours } from '../types'
import { timeToMinutes } from './dates'

export interface Timed {
  id: string
  start: number
  end: number
}

export interface Placed<T extends Timed> {
  item: T
  /** Zero-based lane within its overlap cluster. */
  lane: number
  /** Number of lanes in the cluster; the tile is 1/lanes wide. */
  lanes: number
}

/**
 * Side-by-side layout for overlapping items in one column. Items that overlap
 * (directly or through a chain) form a cluster; each goes in the first lane
 * that is free when it starts, and every item in a cluster shares its lane count.
 */
export function layoutColumn<T extends Timed>(items: T[]): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end || a.id.localeCompare(b.id))
  const result: Placed<T>[] = []
  let cluster: Placed<T>[] = []
  let laneEnds: number[] = []
  let clusterEnd = -Infinity

  const flush = () => {
    for (const p of cluster) p.lanes = laneEnds.length
    result.push(...cluster)
    cluster = []
    laneEnds = []
  }

  for (const item of sorted) {
    if (item.start >= clusterEnd && cluster.length) flush()
    let lane = laneEnds.findIndex((end) => end <= item.start)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(item.end)
    } else {
      laneEnds[lane] = item.end
    }
    cluster.push({ item, lane, lanes: 1 })
    clusterEnd = cluster.length === 1 ? item.end : Math.max(clusterEnd, item.end)
  }
  if (cluster.length) flush()
  return result
}

/**
 * Visible hours for the time grid: at least 08:00 to 18:00, widened to the
 * earliest opening and latest closing time, on whole hours. Returns minutes.
 */
export function visibleHours(opening: WeekHours, min = 8 * 60, max = 18 * 60): { start: number; end: number } {
  let start = min
  let end = max
  for (const day of Object.values(opening)) {
    if (!day) continue
    start = Math.min(start, Math.floor(timeToMinutes(day.start) / 60) * 60)
    end = Math.max(end, Math.ceil(timeToMinutes(day.end) / 60) * 60)
  }
  return { start, end }
}

/** Round minutes to the nearest multiple of `step`. */
export function snapMinutes(minutes: number, step: number): number {
  return Math.round(minutes / step) * step
}
