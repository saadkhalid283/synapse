import { useEffect, useMemo, useState } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { computeBrain, logXp, pickSparkArea, type Brain } from './engine/brain'
import { dayKey } from './engine/dates'
import { demoBrain, uid } from './engine/demo'
import { logKey, type Area, type Habit, type Logs } from './engine/types'

export interface FireEvent {
  id: number
  habitId: string
  date: string
  name: string
  areaId: string
  micro: boolean
  spark: boolean
  xp: number
  at: number
}

export type Sheet = 'peek' | 'half' | 'full'

interface State {
  areas: Area[]
  habits: Habit[]
  logs: Logs
  onboarded: boolean
  sound: boolean
  spark: { date: string; areaId: string | null }
  ambient: boolean
  reminders: boolean
  lastScan: string
  focus: { habitId: string; start: number; minutes: number } | null
  // transient
  mode: 'brain' | 'quick'
  overlay: 'scan' | 'timeline' | 'feats' | 'account' | 'about' | null
  timeline: string | null
  nextUp: string | null
  sheet: Sheet
  setSheet: (s: Sheet) => void
  selected: string | null
  editing: string | 'new' | null
  events: FireEvent[]
  fire: (habitId: string, value: number, micro: boolean, date?: string) => FireEvent | null
  unfire: (habitId: string, date?: string) => void
  updateArea: (id: string, patch: Partial<Pick<Area, 'name' | 'color'>>) => void
  saveHabit: (h: Omit<Habit, 'id' | 'createdAt'> & { id?: string }) => void
  deleteHabit: (id: string) => void
  addArea: (name: string, color: string) => string
  deleteArea: (id: string) => void
  setAreas: (areas: Area[]) => void
  select: (id: string | null) => void
  edit: (id: string | 'new' | null) => void
  setSpark: (date: string, areaId: string | null) => void
  toggleSound: () => void
  loadDemo: () => void
  reset: () => void
  toggleMilestone: (habitId: string, milestoneId: string) => boolean
  setMode: (m: 'brain' | 'quick') => void
  setOverlay: (o: State['overlay']) => void
  setTimeline: (d: string | null) => void
  setFocus: (f: State['focus']) => void
  toggleAmbient: () => void
  setReminders: (on: boolean) => void
  markScan: (date: string) => void
  importData: (d: { areas: Area[]; habits: Habit[]; logs: Logs }) => void
}

let eventId = 0

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      areas: [],
      habits: [],
      logs: {},
      onboarded: false,
      sound: true,
      spark: { date: '', areaId: null },
      ambient: false,
      reminders: false,
      lastScan: '',
      focus: null,
      mode: new URLSearchParams(location.search).get('mode') === 'quick' ? 'quick' : 'brain',
      overlay: null,
      timeline: null,
      nextUp: null,
      sheet: 'half',
      setSheet: (sheet) => set({ sheet }),
      selected: null,
      editing: null,
      events: [],

      fire(habitId, value, micro, date = dayKey()) {
        const { habits, logs, spark } = get()
        const h = habits.find((x) => x.id === habitId)
        if (!h) return null
        const today = date === dayKey()
        const sparkUsed = Object.values(logs).some((l) => l.date === date && l.spark)
        const isSpark = today && !sparkUsed && spark.date === date && spark.areaId === h.areaId
        const log = { habitId, date, value: micro ? 0 : value, micro, spark: isSpark || undefined }
        const ev: FireEvent = {
          id: ++eventId,
          habitId,
          date,
          name: h.name,
          areaId: h.areaId,
          micro,
          spark: isSpark,
          xp: logXp(h, log),
          at: performance.now(),
        }
        // Light up the next habit in this chain, if it isn't done yet.
        const next = habits.find((x) => x.after === habitId && !logs[logKey(x.id, date)])
        set({
          logs: { ...logs, [logKey(habitId, date)]: log },
          events: [...get().events.slice(-8), ev],
          nextUp: today ? (next?.id ?? null) : get().nextUp,
        })
        return ev
      },
      unfire(habitId, date = dayKey()) {
        const logs = { ...get().logs }
        delete logs[logKey(habitId, date)]
        set({ logs })
      },
      updateArea(id, patch) {
        set({ areas: get().areas.map((a) => (a.id === id ? { ...a, ...patch } : a)) })
      },
      saveHabit(input) {
        const { habits } = get()
        if (input.id) {
          set({ habits: habits.map((h) => (h.id === input.id ? { ...h, ...input, id: h.id } : h)) })
        } else {
          set({ habits: [...habits, { ...input, id: uid(), createdAt: dayKey() }] })
        }
      },
      deleteHabit(id) {
        const logs = Object.fromEntries(Object.entries(get().logs).filter(([, l]) => l.habitId !== id))
        set({ habits: get().habits.filter((h) => h.id !== id), logs })
      },
      addArea(name, color) {
        const id = uid()
        set({ areas: [...get().areas, { id, name, color, createdAt: dayKey() }] })
        return id
      },
      deleteArea(id) {
        const gone = new Set(get().habits.filter((h) => h.areaId === id).map((h) => h.id))
        set({
          areas: get().areas.filter((a) => a.id !== id),
          habits: get().habits.filter((h) => !gone.has(h.id)),
          logs: Object.fromEntries(Object.entries(get().logs).filter(([, l]) => !gone.has(l.habitId))),
          selected: null,
        })
      },
      toggleMilestone(habitId, mid) {
        let done = false
        set({
          habits: get().habits.map((h) =>
            h.id !== habitId
              ? h
              : {
                  ...h,
                  milestones: h.milestones?.map((m) => {
                    if (m.id !== mid) return m
                    done = !m.done
                    return { ...m, done, doneAt: done ? dayKey() : undefined }
                  }),
                },
          ),
        })
        return done
      },
      setMode: (mode) => set({ mode }),
      setOverlay: (overlay) => set({ overlay, timeline: null, selected: null }),
      setTimeline: (timeline) => set({ timeline }),
      setFocus: (focus) => set({ focus }),
      toggleAmbient: () => set({ ambient: !get().ambient }),
      setReminders: (reminders) => set({ reminders }),
      markScan: (lastScan) => set({ lastScan }),
      importData: ({ areas, habits, logs }) => set({ areas, habits, logs, onboarded: true, selected: null }),
      setAreas: (areas) => set({ areas, onboarded: true }),
      select: (selected) => set({ selected }),
      edit: (editing) => set({ editing }),
      setSpark: (date, areaId) => set({ spark: { date, areaId } }),
      toggleSound: () => set({ sound: !get().sound }),
      loadDemo: () => set({ ...demoBrain(dayKey()), onboarded: true, selected: null, spark: { date: '', areaId: null } }),
      reset: () =>
        set({ areas: [], habits: [], logs: {}, onboarded: false, selected: null, spark: { date: '', areaId: null } }),
    }),
    {
      name: 'synapse-v1',
      partialize: (s) => ({
        areas: s.areas,
        habits: s.habits,
        logs: s.logs,
        onboarded: s.onboarded,
        sound: s.sound,
        spark: s.spark,
        ambient: s.ambient,
        reminders: s.reminders,
        lastScan: s.lastScan,
        focus: s.focus,
      }),
    },
  ),
)

/** Today's date key, rolling over at midnight while the app stays open. */
export function useToday() {
  const [today, setToday] = useState(dayKey)
  useEffect(() => {
    const t = setInterval(() => setToday(dayKey()), 30_000)
    return () => clearInterval(t)
  }, [])
  return today
}

export function useBrain(): Brain {
  const areas = useStore((s) => s.areas)
  const habits = useStore((s) => s.habits)
  const logs = useStore((s) => s.logs)
  const spark = useStore((s) => s.spark)
  const setSpark = useStore((s) => s.setSpark)
  const today = useToday()
  const brain = useMemo(
    () => computeBrain(areas, habits, logs, today, spark.date === today ? spark.areaId : null),
    [areas, habits, logs, today, spark],
  )
  // Choose today's Spark once per day, from the weakest region.
  useEffect(() => {
    if (spark.date !== today && habits.length) setSpark(today, pickSparkArea(brain))
  }, [today, spark.date, habits.length, brain, setSpark])
  return brain
}
