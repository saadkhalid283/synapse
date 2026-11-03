import { useBrainCtx } from '../brainContext'
import { useStore } from '../store'
import { burst } from './Bursts'
import { buzz, fireSound } from './sound'

export type At = HTMLElement | { x: number; y: number }

const point = (at: At) => {
  if ('x' in at) return at
  const r = at.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

export function useFire() {
  const brain = useBrainCtx()
  return (habitId: string, value: number, micro: boolean, at: At, date?: string) => {
    const ev = useStore.getState().fire(habitId, value, micro, date)
    if (!ev) return
    const a = brain.areas.find((x) => x.area.id === ev.areaId)
    burst({
      ...point(at),
      color: ev.spark ? '#d9b26a' : a?.area.color ?? '#4fd8e8',
      text: ev.spark ? `SPARK ABSORBED  +${ev.xp} XP` : `+${ev.xp} XP`,
      big: ev.spark || !micro,
    })
    fireSound(a?.index ?? 0, micro, ev.spark)
    buzz(ev.spark ? [20, 40, 20, 40, 60] : [15, 30, 40])
  }
}
