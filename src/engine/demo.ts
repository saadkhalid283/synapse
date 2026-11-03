import { addDays } from './dates'
import { logKey, type Area, type Habit, type Logs } from './types'

export const PALETTE = ['#4fd8e8', '#a78bfa', '#e8b04a', '#7c9cff', '#e9d8a6', '#5fd39a', '#f0708a', '#d4e157']

export const AREA_PRESETS = ['Body', 'Mind', 'Craft', 'Wealth', 'Bonds', 'Spirit', 'Career', 'Learning']

export const uid = () => Math.random().toString(36).slice(2, 10)

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Seed {
  area: number
  name: string
  target: number
  unit: string
  micro: string
  perWeek: number
  age: number
  /** Chance of doing it, given days ago. */
  p: (ago: number) => number
}

/** Region names for the sample brain, in PALETTE order. */
const REGIONS = ['Body', 'Mind', 'Career', 'Wealth', 'Bonds']

const steady = (p: number) => () => p

const SEEDS: Seed[] = [
  { area: 0, name: 'Walk', target: 8000, unit: 'steps', micro: 'Walk 5 minutes', perWeek: 7, age: 90, p: steady(0.72) },
  { area: 0, name: 'Workout', target: 30, unit: 'min', micro: '10 push-ups', perWeek: 4, age: 90, p: (a) => (a < 30 ? 0.75 : 0.45) },
  { area: 0, name: 'Asleep by 11', target: 1, unit: '', micro: 'Screens off at 11', perWeek: 7, age: 70, p: steady(0.68) },
  { area: 1, name: 'Meditate', target: 10, unit: 'min', micro: 'Three slow breaths', perWeek: 7, age: 90, p: steady(0.94) },
  { area: 1, name: 'Journal', target: 1, unit: 'page', micro: 'Write one line', perWeek: 7, age: 60, p: steady(0.6) },
  { area: 1, name: 'Read', target: 20, unit: 'pages', micro: 'Read one page', perWeek: 7, age: 90, p: (a) => (a <= 1 ? 0 : 0.8) },
  { area: 2, name: 'Deep work', target: 90, unit: 'min', micro: '25 focused minutes', perWeek: 5, age: 80, p: steady(0.7) },
  { area: 2, name: 'Learn a skill', target: 30, unit: 'min', micro: 'One short lesson', perWeek: 4, age: 90, p: (a) => (a < 12 ? 0.12 : 0.8) },
  { area: 3, name: 'Track spending', target: 1, unit: '', micro: 'Log one purchase', perWeek: 7, age: 75, p: steady(0.6) },
  { area: 3, name: 'Save', target: 1, unit: 'transfer', micro: 'Move any amount', perWeek: 1, age: 60, p: steady(0.5) },
  { area: 4, name: 'Call family', target: 1, unit: 'call', micro: 'Send a voice note', perWeek: 3, age: 80, p: (a) => (a < 25 ? 0.1 : 0.4) },
]

export function demoBrain(today: string) {
  const rand = mulberry32(42)
  const areas: Area[] = REGIONS.map((name, i) => ({
    id: `demo-a${i}`,
    name,
    color: PALETTE[i],
    createdAt: addDays(today, -90),
  }))
  const habits: Habit[] = SEEDS.map((s, i) => ({
    id: `demo-h${i}`,
    areaId: areas[s.area].id,
    name: s.name,
    target: s.target,
    unit: s.unit,
    micro: s.micro,
    perWeek: s.perWeek,
    createdAt: addDays(today, -s.age),
  }))
  const slots: Record<string, Habit['slot']> = {
    Meditate: 'morning', Workout: 'morning', 'Deep work': 'morning',
    Walk: 'day', 'Learn a skill': 'day', 'Call family': 'day',
    Journal: 'night', Read: 'night', 'Asleep by 11': 'night', 'Track spending': 'night',
  }
  const goals: Record<string, string[]> = {
    Workout: ['Run a 5K', '20 push-ups in a row', 'Run a 10K'],
    'Learn a skill': ['Finish the beginner course', 'Build a small project', 'Teach it to someone'],
    Save: ['Emergency fund: 1 month', 'Emergency fund: 3 months'],
  }
  habits.forEach((h, i) => {
    h.slot = slots[h.name] ?? 'any'
    h.milestones = goals[h.name]?.map((text, j) => ({ id: `m${i}-${j}`, text, done: j === 0 && SEEDS[i].p(0) > 0.4 }))
  })
  // An evening wind-down chain: journal, then read, then lights out.
  const byName = (n: string) => habits.find((h) => h.name === n)!
  byName('Read').after = byName('Journal').id
  byName('Asleep by 11').after = byName('Read').id
  const logs: Logs = {}
  SEEDS.forEach((s, i) => {
    const h = habits[i]
    for (let ago = s.age; ago >= 1; ago--) {
      const dailyChance = s.perWeek >= 7 ? s.p(ago) : (s.p(ago) * s.perWeek) / 7 + 0.08
      if (rand() > dailyChance) continue
      const date = addDays(today, -ago)
      const micro = rand() < 0.1
      const value = micro ? 0 : Math.max(1, Math.round(s.target * (0.85 + rand() * 0.35)))
      logs[logKey(h.id, date)] = { habitId: h.id, date, value, micro }
    }
  })
  // Keep the steady habits steady yesterday so the demo shows one clear rescue, not a pile-up.
  for (const i of [0, 1, 2, 3, 8]) {
    const h = habits[i]
    const date = addDays(today, -1)
    logs[logKey(h.id, date)] ??= { habitId: h.id, date, value: h.target, micro: false }
  }
  // A couple of fires already landed today.
  for (const i of [3, 0]) {
    const h = habits[i]
    logs[logKey(h.id, today)] = { habitId: h.id, date: today, value: h.target, micro: false }
  }
  return { areas, habits, logs }
}
