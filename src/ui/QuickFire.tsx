import { AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react'
import { useState } from 'react'
import { useBrainCtx } from '../brainContext'
import type { HabitStats } from '../engine/brain'
import { currentSlot, type Slot } from '../engine/types'
import { useStore } from '../store'
import { status } from './Dock'
import { tickSound } from './sound'
import { useFire } from './useFire'

const SLOTS: (Slot | 'all')[] = ['all', 'morning', 'day', 'night']
const SWIPE = 90

function Tile({ s, color, next, i }: { s: HabitStats; color: string; next: boolean; i: number }) {
  const fire = useFire()
  const unfire = useStore((st) => st.unfire)
  const x = useMotionValue(0)
  const fireOpacity = useTransform(x, [0, SWIPE], [0, 1])
  const microOpacity = useTransform(x, [-SWIPE, 0], [1, 0])
  const done = !!s.todayLog
  const st = status(s)
  const h = s.habit

  return (
    <motion.div
      className={`tile ${done ? 'done' : ''} ${s.atRisk && !done ? 'risk' : ''} ${next && !done ? 'next' : ''}`}
      style={{ '--c': color } as React.CSSProperties}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.03, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
    >
      <motion.span className="tile-hint fire" style={{ opacity: fireOpacity }}>FIRE →</motion.span>
      <motion.span className="tile-hint micro" style={{ opacity: microOpacity }}>← μ MICRO</motion.span>
      <motion.div
        className="tile-face"
        style={{ x }}
        drag={done ? false : 'x'}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.6}
        onDragEnd={(e, info) => {
          const el = (e.target as HTMLElement).closest('.tile') as HTMLElement
          if (info.offset.x > SWIPE) fire(h.id, h.target, false, el)
          else if (info.offset.x < -SWIPE) fire(h.id, 0, true, el)
        }}
      >
        <span className="tile-bar" />
        <div className="tile-top">
          <span className={`chip ${next && !done ? 'next' : st.tone}`}>{next && !done ? 'NEXT IN CHAIN' : st.text}</span>
          <span className="mono dim">{Math.round(s.momentum)}%</span>
        </div>
        <h3>{h.name}</h3>
        <p className="dim">
          {h.target > 1 || h.unit ? `${h.target} ${h.unit}` : 'Do it once'} · μ {h.micro || 'tiny version'}
        </p>
        <div className="tile-meter">
          <i style={{ width: `${s.momentum}%` }} />
        </div>
        {done && (
          <button
            className="tile-undo mono"
            onClick={() => {
              tickSound()
              unfire(h.id)
            }}
          >
            FIRED · UNDO
          </button>
        )}
      </motion.div>
    </motion.div>
  )
}

export function QuickFire() {
  const brain = useBrainCtx()
  const mode = useStore((s) => s.mode)
  const setMode = useStore((s) => s.setMode)
  const nextUp = useStore((s) => s.nextUp)
  const now = currentSlot()
  const [slot, setSlot] = useState<Slot | 'all'>(now)
  const colors = Object.fromEntries(brain.areas.map((a) => [a.area.id, a.area.color]))
  const list = Object.values(brain.habits)
    .filter((s) => slot === 'all' || !s.habit.slot || s.habit.slot === 'any' || s.habit.slot === slot)
    .sort((a, b) => Number(!!a.todayLog) - Number(!!b.todayLog) || Number(b.atRisk) - Number(a.atRisk))
  const done = list.filter((s) => s.todayLog).length

  return (
    <AnimatePresence>
      {mode === 'quick' && (
        <motion.div
          className="quick"
          initial={{ opacity: 0, scale: 1.02 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        >
          <header className="quick-head">
            <div>
              <p className="eyebrow">QUICK FIRE · SWIPE RIGHT TO FIRE, LEFT FOR MICRO</p>
              <h2>
                {done}
                <span>/{list.length} fired</span>
              </h2>
            </div>
            <button className="ghost" onClick={() => setMode('brain')}>
              Back to brain
            </button>
          </header>
          <nav className="slot-tabs">
            {SLOTS.map((s) => (
              <button key={s} className={s === slot ? 'on' : ''} onClick={() => setSlot(s)}>
                {s}
                {s === now && <em>NOW</em>}
              </button>
            ))}
          </nav>
          <div className="tiles">
            {list.map((s, i) => (
              <Tile key={s.habit.id} s={s} color={colors[s.habit.areaId]} next={nextUp === s.habit.id} i={i} />
            ))}
            {!list.length && <p className="empty">Nothing scheduled for this part of the day.</p>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
