import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { dayKey } from '../engine/dates'
import { useStore, type FireEvent } from '../store'
import { tickSound } from './sound'

const SHOW_MS = 5000

/** "Fired X · UNDO" bar after every fire, so a mis-flick costs nothing. */
export function Toast() {
  const [ev, setEv] = useState<FireEvent | null>(null)

  useEffect(
    () =>
      useStore.subscribe((s, prev) => {
        const last = s.events[s.events.length - 1]
        if (last && last !== prev.events[prev.events.length - 1]) setEv(last)
      }),
    [],
  )

  useEffect(() => {
    if (!ev) return
    const t = setTimeout(() => setEv(null), SHOW_MS)
    return () => clearTimeout(t)
  }, [ev])

  return (
    <AnimatePresence>
      {ev && (
        <motion.div
          key={ev.id}
          className="toast"
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        >
          <motion.i className="toast-timer" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: SHOW_MS / 1000, ease: 'linear' }} />
          <span>
            <b>{ev.micro ? 'Micro-fired' : 'Fired'}</b> {ev.name}
            {ev.date !== dayKey() && <em> · yesterday</em>}
            <em> · +{ev.xp} XP</em>
          </span>
          <button
            onClick={() => {
              tickSound()
              useStore.getState().unfire(ev.habitId, ev.date)
              setEv(null)
            }}
          >
            UNDO
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
