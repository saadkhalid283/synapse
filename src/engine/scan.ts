import { computeBrain, type Brain, type HabitStats } from './brain'
import { addDays } from './dates'
import type { Area, Habit, Logs } from './types'

/** Logs and habits as they existed at the end of `date`. */
export function snapshotAt(areas: Area[], habits: Habit[], logs: Logs, date: string): Brain {
  const hs = habits.filter((h) => h.createdAt <= date)
  const ls: Logs = {}
  for (const [k, l] of Object.entries(logs)) if (l.date <= date) ls[k] = l
  return computeBrain(areas, hs, ls, date, null)
}

export interface RegionDelta {
  area: Area
  now: number
  prev: number
  delta: number
}

export interface Scan {
  regions: RegionDelta[]
  firesThisWeek: number
  firesLastWeek: number
  best: RegionDelta | null
  worst: RegionDelta | null
  focus: HabitStats | null
  newlyHardwired: HabitStats[]
}

export function weeklyScan(areas: Area[], habits: Habit[], logs: Logs, today: string): Scan {
  const now = computeBrain(areas, habits, logs, today, null)
  const past = snapshotAt(areas, habits, logs, addDays(today, -7))
  const regions = now.areas
    .filter((a) => a.habits.length)
    .map((a) => {
      const prev = past.areas.find((p) => p.area.id === a.area.id)?.charge ?? 0
      return { area: a.area, now: a.charge, prev, delta: a.charge - prev }
    })
  const cut1 = addDays(today, -7)
  const cut2 = addDays(today, -14)
  let firesThisWeek = 0
  let firesLastWeek = 0
  for (const l of Object.values(logs)) {
    if (l.date > cut1) firesThisWeek++
    else if (l.date > cut2) firesLastWeek++
  }
  const sorted = [...regions].sort((a, b) => b.delta - a.delta)
  // Next week's focus: the weakest pathway that is still worth saving.
  const focus =
    Object.values(now.habits)
      .filter((s) => s.ageDays >= 3)
      .sort((a, b) => a.momentum - b.momentum)[0] ?? null
  const newlyHardwired = Object.values(now.habits).filter((s) => s.hardwired && !past.habits[s.habit.id]?.hardwired)
  return {
    regions,
    firesThisWeek,
    firesLastWeek,
    best: sorted[0] ?? null,
    worst: sorted[sorted.length - 1] ?? null,
    focus,
    newlyHardwired,
  }
}
