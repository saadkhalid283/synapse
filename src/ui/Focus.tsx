import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { tickSound } from './sound'
import { useFire } from './useFire'

export const FOCUS_MINUTES = 25

/** Minutes logged when a focus session ends: real minutes for minute-based habits, else a full fire. */
const valueFor = (unit: string, target: number, minutes: number) => (/min/i.test(unit) ? Math.max(1, Math.round(minutes)) : target)

export function Focus() {
  const focus = useStore((s) => s.focus)
  const habits = useStore((s) => s.habits)
  const areas = useStore((s) => s.areas)
  const setFocus = useStore((s) => s.setFocus)
  const fire = useFire()
  const box = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(Date.now())
  const h = habits.find((x) => x.id === focus?.habitId)
  const color = areas.find((a) => a.id === h?.areaId)?.color ?? '#4fd8e8'

  useEffect(() => {
    if (!focus) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [focus])

  const total = (focus?.minutes ?? FOCUS_MINUTES) * 60_000
  const elapsed = focus ? Math.min(total, now - focus.start) : 0
  const left = total - elapsed

  const finish = (minutes: number) => {
    if (!focus || !h || !box.current) return
    fire(h.id, valueFor(h.unit, h.target, minutes), false, box.current)
    setFocus(null)
  }

  useEffect(() => {
    if (focus && h && left <= 0) finish(focus.minutes)
  }, [left <= 0])

  const mm = String(Math.floor(left / 60_000)).padStart(2, '0')
  const ss = String(Math.floor((left % 60_000) / 1000)).padStart(2, '0')

  return (
    <AnimatePresence>
      {focus && h && (
        <motion.div className="focus" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            ref={box}
            className="focus-box panel"
            style={{ '--c': color } as React.CSSProperties}
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ ease: [0.16, 1, 0.3, 1], duration: 0.5 }}
          >
            <p className="eyebrow">FOCUS SESSION · {h.name}</p>
            <div className="focus-time mono">
              {mm}
              <span>:</span>
              {ss}
            </div>
            <div className="focus-bar">
              <i style={{ width: `${(elapsed / total) * 100}%` }} />
              {Array.from({ length: 24 }, (_, i) => (
                <b key={i} style={{ left: `${((i + 1) / 25) * 100}%` }} />
              ))}
            </div>
            <p className="dim focus-note">Stay with one thing. When the bar fills, this neuron fires on its own.</p>
            <div className="focus-actions">
              <button
                className="ghost"
                onClick={() => {
                  tickSound()
                  setFocus(null)
                }}
              >
                Abandon
              </button>
              <button className="primary" onClick={() => finish(elapsed / 60_000)}>
                Finish now · fire
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
