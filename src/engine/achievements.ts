import type { Brain } from './brain'
import type { Habit, Logs } from './types'

export interface Achievement {
  id: string
  name: string
  desc: string
  unlocked: boolean
}

/** Unlocks become permanent structures orbiting the core. */
export function achievements(brain: Brain, habits: Habit[], logs: Logs): Achievement[] {
  const all = Object.values(brain.habits)
  const live = brain.areas.filter((a) => a.habits.length)
  const ls = Object.values(logs)
  return [
    { id: 'first', name: 'First Signal', desc: 'Fire your first neuron.', unlocked: ls.length > 0 },
    { id: 'sync', name: 'Full Sync', desc: 'Fire every neuron in one day.', unlocked: brain.totalHabits > 0 && brain.firedToday === brain.totalHabits },
    { id: 'chain7', name: 'Seven Day Chain', desc: 'Keep any habit going 7 days straight.', unlocked: all.some((s) => s.chain >= 7) },
    { id: 'chain30', name: 'Thirty Day Chain', desc: 'Keep any habit going 30 days straight.', unlocked: all.some((s) => s.chain >= 30) },
    { id: 'wired', name: 'Hardwired', desc: 'Turn a pathway gold.', unlocked: all.some((s) => s.hardwired) },
    { id: 'spark', name: 'Spark Catcher', desc: 'Absorb a daily Spark.', unlocked: ls.some((l) => l.spark) },
    { id: 'integrate', name: 'Integrated Mind', desc: 'Reach 50% Integration.', unlocked: brain.integration >= 50 },
    { id: 'balance', name: 'Equilibrium', desc: 'Every region above 40% charge.', unlocked: live.length > 1 && live.every((a) => a.charge >= 40) },
    { id: 'goal', name: 'Milestone', desc: 'Complete a goal milestone.', unlocked: habits.some((h) => h.milestones?.some((m) => m.done)) },
    { id: 'xp1k', name: 'Kilo Mind', desc: 'Earn 1,000 XP.', unlocked: brain.totalXp >= 1000 },
    { id: 'xp5k', name: 'Deep Mind', desc: 'Earn 5,000 XP.', unlocked: brain.totalXp >= 5000 },
    { id: 'luminous', name: 'Luminous Region', desc: 'Grow a region to the Luminous stage.', unlocked: brain.areas.some((a) => a.stage >= 4) },
  ]
}
