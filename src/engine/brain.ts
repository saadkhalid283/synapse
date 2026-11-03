import { addDays, diffDays } from './dates'
import { logKey, type Area, type Habit, type Log, type Logs } from './types'

/** Daily carry-over of momentum. 0.88 means a perfect week takes a new habit to ~59%. */
export const DECAY = 0.88
/** Below this a pathway is considered fading. */
export const FADE_LINE = 40
/** Average days of practice before a habit runs on autopilot (Lally et al., 2009). */
export const WIRE_DAYS = 66
const HISTORY_CAP = 400

export const STAGES = ['Seed', 'Sprouting', 'Branching', 'Networked', 'Luminous', 'Transcendent'] as const
const STAGE_LEVELS = [1, 3, 5, 8, 12, 17]

export interface HabitStats {
  habit: Habit
  /** 0..100 */
  momentum: number
  /** Momentum for the last 30 days, oldest first. */
  momentumSeries: number[]
  /** Raw credit (0..1) for the last 91 days, oldest first, today last. */
  credits: number[]
  todayLog?: Log
  ageDays: number
  atRisk: boolean
  fading: boolean
  /** Days until momentum drops under FADE_LINE if nothing is done. */
  fadesIn: number
  /** 0..1 progress toward hardwired. */
  wired: number
  hardwired: boolean
  chain: number
  total: number
  xp: number
}

export interface EchoStats {
  you: number[]
  echo: number[]
  gap: number
  baseline: boolean
}

export interface AreaStats {
  area: Area
  index: number
  habits: HabitStats[]
  charge: number
  xp: number
  level: number
  levelProgress: number
  stage: number
  stageName: string
  dormant: boolean
  eeg: number[]
  echo: EchoStats
  firedToday: number
}

export interface Bridge {
  a: string
  b: string
  strength: number
}

export interface Brain {
  today: string
  areas: AreaStats[]
  habits: Record<string, HabitStats>
  charge: number
  integration: number
  bridges: Bridge[]
  sparkAreaId: string | null
  sparkAbsorbed: boolean
  firedToday: number
  totalHabits: number
  atRisk: HabitStats[]
  totalXp: number
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))

export const rawCredit = (h: Habit, log?: Log) => {
  if (!log) return 0
  if (log.micro) return 0.5
  return clamp(log.value / Math.max(h.target, 0.0001))
}

export const logXp = (h: Habit, log: Log) => {
  const base = log.micro ? 5 : Math.round(10 * rawCredit(h, log))
  return base * (log.spark ? 2 : 1)
}

export const xpForLevel = (level: number) => 40 * (level - 1) ** 2
export const levelForXp = (xp: number) => Math.floor(Math.sqrt(xp / 40)) + 1

export function habitStats(h: Habit, logs: Logs, today: string): HabitStats {
  const floor = addDays(today, -HISTORY_CAP)
  const start = h.createdAt < floor ? floor : h.createdAt > today ? today : h.createdAt
  const n = diffDays(start, today) + 1
  const dates: string[] = []
  const raw: number[] = []
  for (let i = 0; i < n; i++) {
    const d = addDays(start, i)
    dates.push(d)
    raw.push(rawCredit(h, logs[logKey(h.id, d)]))
  }

  // Weekly habits are judged on a rolling 7-day window, so one done day doesn't count as six misses.
  const day = raw.map((c, i) => {
    if (h.perWeek >= 7) return c
    let s = 0
    for (let j = Math.max(0, i - 6); j <= i; j++) s += raw[j]
    return clamp(s / h.perWeek)
  })

  const todayDone = raw[n - 1] > 0
  let m = 0
  let cumulative = 0
  const series: number[] = []
  for (let i = 0; i < n; i++) {
    // An unfired today is not a miss yet.
    if (i === n - 1 && !todayDone) {
      series.push(m * 100)
      break
    }
    m = m * DECAY + day[i] * (1 - DECAY)
    cumulative += day[i]
    series.push(m * 100)
  }
  const momentum = m * 100

  let lastDoneAgo = Infinity
  for (let i = n - 1; i >= 0; i--) {
    if (raw[i] > 0) {
      lastDoneAgo = n - 1 - i
      break
    }
  }
  const ageDays = n - 1
  const allowedGap = h.perWeek >= 7 ? 1 : Math.ceil(7 / h.perWeek)
  const atRisk = !todayDone && ageDays >= 2 && lastDoneAgo > allowedGap && lastDoneAgo !== Infinity

  const fadesIn = momentum <= FADE_LINE ? 0 : Math.ceil(Math.log(FADE_LINE / momentum) / Math.log(DECAY))

  let chain = 0
  for (let i = todayDone ? n - 1 : n - 2; i >= 0 && day[i] >= 0.5; i--) chain++

  let total = 0
  let xp = 0
  for (const d of dates) {
    const log = logs[logKey(h.id, d)]
    if (!log) continue
    total += log.micro ? 0 : log.value
    xp += logXp(h, log)
  }

  const credits: number[] = []
  for (let i = 90; i >= 0; i--) {
    const idx = n - 1 - i
    credits.push(idx >= 0 ? raw[idx] : 0)
  }

  const wired = clamp(cumulative / WIRE_DAYS)
  return {
    habit: h,
    momentum,
    momentumSeries: series.slice(-30),
    credits,
    todayLog: logs[logKey(h.id, today)],
    ageDays,
    atRisk,
    fading: momentum < FADE_LINE && ageDays >= 5,
    fadesIn,
    wired,
    hardwired: wired >= 1 && momentum >= 55,
    chain,
    total,
    xp,
  }
}

/** 0..1 activity for one area on one day; weekly habits are scaled to their weekly target. */
function areaActivity(habits: Habit[], logs: Logs, date: string) {
  if (!habits.length) return 0
  let s = 0
  for (const h of habits) s += rawCredit(h, logs[logKey(h.id, date)]) * (7 / Math.min(7, h.perWeek))
  return clamp(s / habits.length)
}

function echoStats(habits: Habit[], logs: Logs, today: string): EchoStats {
  const span = 30
  const first = habits.reduce((a, h) => (h.createdAt < a ? h.createdAt : a), today)
  const n = Math.min(HISTORY_CAP, diffDays(first, today) + 1)
  const act: number[] = []
  for (let i = n - 1; i >= 0; i--) act.push(areaActivity(habits, logs, addDays(today, -i)))

  const cum = (arr: number[]) => {
    let s = 0
    return arr.map((v) => (s += v))
  }
  const you = cum(act.slice(-span))
  while (you.length < span) you.unshift(0)

  // The Echo is your best 30-day stretch that finished before the current one began.
  let best: number[] | null = null
  let bestSum = -1
  for (let end = n - span - 1; end >= span - 1; end--) {
    const w = act.slice(end - span + 1, end + 1)
    const s = w.reduce((a, b) => a + b, 0)
    if (s > bestSum) {
      bestSum = s
      best = w
    }
  }
  const baseline = !best || bestSum < span * 0.5
  const echo = cum(baseline ? new Array(span).fill(0.7) : best!)
  return { you, echo, gap: you[span - 1] - echo[span - 1], baseline }
}

export function computeBrain(
  areas: Area[],
  habits: Habit[],
  logs: Logs,
  today: string,
  sparkAreaId: string | null,
): Brain {
  const hs: Record<string, HabitStats> = {}
  for (const h of habits) hs[h.id] = habitStats(h, logs, today)

  const areaStats: AreaStats[] = areas.map((area, index) => {
    const own = habits.filter((h) => h.areaId === area.id)
    const stats = own.map((h) => hs[h.id])
    const charge = stats.length ? stats.reduce((a, s) => a + s.momentum, 0) / stats.length : 0
    const xp = stats.reduce((a, s) => a + s.xp, 0)
    const level = levelForXp(xp)
    const lo = xpForLevel(level)
    const hi = xpForLevel(level + 1)
    let stage = 0
    STAGE_LEVELS.forEach((l, i) => {
      if (level >= l) stage = i
    })
    const eeg: number[] = []
    for (let i = 29; i >= 0; i--) eeg.push(areaActivity(own, logs, addDays(today, -i)))
    return {
      area,
      index,
      habits: stats,
      charge,
      xp,
      level,
      levelProgress: (xp - lo) / (hi - lo),
      stage,
      stageName: STAGES[stage],
      dormant: stats.length > 0 && charge < 25,
      eeg,
      echo: echoStats(own, logs, today),
      firedToday: stats.filter((s) => s.todayLog).length,
    }
  })

  const live = areaStats.filter((a) => a.habits.length)
  const bridges: Bridge[] = []
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      let both = 0
      for (let d = 0; d < 14; d++) {
        if (live[i].eeg[29 - d] > 0 && live[j].eeg[29 - d] > 0) both++
      }
      bridges.push({ a: live[i].area.id, b: live[j].area.id, strength: both / 14 })
    }
  }
  const integration = bridges.length ? (bridges.reduce((a, b) => a + b.strength, 0) / bridges.length) * 100 : 0
  const charge = live.length ? live.reduce((a, s) => a + s.charge, 0) / live.length : 0
  const all = Object.values(hs)
  const sparkLive = live.some((a) => a.area.id === sparkAreaId) ? sparkAreaId : null

  return {
    today,
    areas: areaStats,
    habits: hs,
    charge,
    integration,
    bridges,
    sparkAreaId: sparkLive,
    sparkAbsorbed: all.some((s) => s.todayLog?.spark),
    firedToday: all.filter((s) => s.todayLog).length,
    totalHabits: all.length,
    atRisk: all.filter((s) => s.atRisk),
    totalXp: all.reduce((a, s) => a + s.xp, 0),
  }
}

/** The Spark drifts to the region that needs you most. */
export function pickSparkArea(brain: Brain): string | null {
  const live = brain.areas.filter((a) => a.habits.length)
  if (!live.length) return null
  return live.reduce((w, a) => (a.charge < w.charge ? a : w)).area.id
}
