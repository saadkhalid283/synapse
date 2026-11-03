export interface Area {
  id: string
  name: string
  color: string
  createdAt: string
}

export type Slot = 'morning' | 'day' | 'night' | 'any'

export interface Milestone {
  id: string
  text: string
  done: boolean
  doneAt?: string
}

export interface Habit {
  id: string
  areaId: string
  name: string
  /** Amount that counts as a full fire, e.g. 20 (pages). 1 for yes/no habits. */
  target: number
  unit: string
  /** The tiny version that keeps the pathway alive on bad days. */
  micro: string
  /** 7 = daily, otherwise times per week. */
  perWeek: number
  createdAt: string
  /** When in the day this habit belongs. */
  slot?: Slot
  /** Habit this one follows in a chain. */
  after?: string
  /** Finite goals inside an ongoing habit. */
  milestones?: Milestone[]
}

export const currentSlot = (d = new Date()): Slot => {
  const h = d.getHours()
  return h >= 4 && h < 11 ? 'morning' : h >= 11 && h < 18 ? 'day' : 'night'
}

export interface Log {
  habitId: string
  date: string
  value: number
  micro: boolean
  spark?: boolean
}

export type Logs = Record<string, Log>

export const logKey = (habitId: string, date: string) => `${habitId}|${date}`
