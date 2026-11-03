import { describe, expect, it } from 'vitest'
import { DECAY, computeBrain, habitStats, levelForXp, rawCredit, xpForLevel } from './brain'
import { addDays } from './dates'
import { achievements } from './achievements'
import { weeklyScan } from './scan'
import { logKey, type Habit, type Logs } from './types'

const TODAY = '2026-11-04'
const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1', areaId: 'a1', name: 'Read', target: 20, unit: 'pages', micro: 'One page', perWeek: 7,
  createdAt: addDays(TODAY, -30), ...over,
})
const logDays = (h: Habit, daysAgo: number[], over: { value?: number; micro?: boolean } = {}): Logs => {
  const logs: Logs = {}
  for (const d of daysAgo) {
    const date = addDays(TODAY, -d)
    logs[logKey(h.id, date)] = { habitId: h.id, date, value: over.value ?? h.target, micro: over.micro ?? false }
  }
  return logs
}
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

describe('credit', () => {
  it('scales with amount and caps at a full fire', () => {
    const h = habit()
    expect(rawCredit(h, { habitId: 'h1', date: TODAY, value: 10, micro: false })).toBe(0.5)
    expect(rawCredit(h, { habitId: 'h1', date: TODAY, value: 50, micro: false })).toBe(1)
  })
  it('counts a micro-fire as half', () => {
    expect(rawCredit(habit(), { habitId: 'h1', date: TODAY, value: 0, micro: true })).toBe(0.5)
  })
})

describe('momentum', () => {
  it('climbs toward 100 with perfect days', () => {
    const h = habit()
    const s = habitStats(h, logDays(h, range(0, 30)), TODAY)
    expect(s.momentum).toBeGreaterThan(95)
  })
  it('dents but does not reset after one missed day', () => {
    const h = habit()
    const full = habitStats(h, logDays(h, range(1, 30)), TODAY).momentum
    const missed = habitStats(h, logDays(h, range(2, 30)), TODAY).momentum
    expect(missed).toBeCloseTo(full * DECAY, 0)
    expect(missed).toBeGreaterThan(full * 0.8)
  })
  it('does not punish today before it is over', () => {
    const h = habit()
    const s = habitStats(h, logDays(h, range(1, 30)), TODAY)
    expect(s.todayLog).toBeUndefined()
    expect(s.atRisk).toBe(false)
  })
  it('flags never-miss-twice after a missed yesterday', () => {
    const h = habit()
    expect(habitStats(h, logDays(h, range(2, 30)), TODAY).atRisk).toBe(true)
  })
  it('judges weekly habits on a rolling window', () => {
    const h = habit({ perWeek: 3 })
    const days = range(0, 30).filter((d) => d % 7 === 0 || d % 7 === 2 || d % 7 === 4)
    expect(habitStats(h, logDays(h, days), TODAY).momentum).toBeGreaterThan(80)
  })
  it('hardwires after ~66 strong days', () => {
    const h = habit({ createdAt: addDays(TODAY, -80) })
    const s = habitStats(h, logDays(h, range(0, 80)), TODAY)
    expect(s.hardwired).toBe(true)
    expect(s.chain).toBe(81)
  })
})

describe('levels', () => {
  it('round-trips xp thresholds', () => {
    for (const l of [1, 2, 5, 12]) expect(levelForXp(xpForLevel(l))).toBe(l)
  })
})

describe('brain', () => {
  const areas = [
    { id: 'a1', name: 'Mind', color: '#fff', createdAt: addDays(TODAY, -30) },
    { id: 'a2', name: 'Body', color: '#000', createdAt: addDays(TODAY, -30) },
  ]
  const h1 = habit()
  const h2 = habit({ id: 'h2', areaId: 'a2', name: 'Run' })
  const logs = { ...logDays(h1, range(0, 13)), ...logDays(h2, range(0, 13)) }

  it('rewards doing both regions on the same days with integration', () => {
    const b = computeBrain(areas, [h1, h2], logs, TODAY, null)
    expect(b.integration).toBe(100)
    expect(b.firedToday).toBe(2)
  })
  it('unlocks full sync and first signal', () => {
    const b = computeBrain(areas, [h1, h2], logs, TODAY, null)
    const got = achievements(b, [h1, h2], logs).filter((a) => a.unlocked).map((a) => a.id)
    expect(got).toContain('sync')
    expect(got).toContain('first')
  })
  it('weekly scan counts fires per week', () => {
    const scan = weeklyScan(areas, [h1, h2], logs, TODAY)
    expect(scan.firesThisWeek).toBe(14)
    expect(scan.firesLastWeek).toBe(14)
  })
})
