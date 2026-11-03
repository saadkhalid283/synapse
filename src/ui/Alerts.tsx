import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useBrainCtx } from '../brainContext'
import { useStore } from '../store'

interface Alert {
  id: string
  tone: 'spark' | 'risk' | 'dormant' | 'sync'
  text: string
  area?: string
}

export function Alerts() {
  const brain = useBrainCtx()
  const select = useStore((s) => s.select)
  const [hidden, setHidden] = useState<Set<string>>(new Set())

  const alerts: Alert[] = []
  if (brain.totalHabits && brain.firedToday === brain.totalHabits) {
    alerts.push({ id: `sync-${brain.today}`, tone: 'sync', text: 'Full sync. Every neuron fired today. This is how rewiring feels.' })
  }
  if (brain.atRisk.length) {
    const all = brain.atRisk.map((s) => s.habit.name)
    const names = all.slice(0, 2).join(', ') + (all.length > 2 ? ` +${all.length - 2} more` : '')
    alerts.push({
      id: `risk-${brain.today}-${names}`,
      tone: 'risk',
      text: `Never miss twice: ${names}. Fire it today, even the micro version.`,
      area: brain.atRisk[0].habit.areaId,
    })
  }
  const spark = brain.areas.find((a) => a.area.id === brain.sparkAreaId)
  if (spark && !brain.sparkAbsorbed) {
    alerts.push({
      id: `spark-${brain.today}`,
      tone: 'spark',
      text: `A Spark is drifting near ${spark.area.name}. Fire any ${spark.area.name} habit today for 2× XP.`,
      area: spark.area.id,
    })
  }
  for (const a of brain.areas.filter((x) => x.dormant)) {
    alerts.push({ id: `dorm-${a.area.id}-${brain.today}`, tone: 'dormant', text: `${a.area.name} is going dormant.`, area: a.area.id })
  }
  const visible = alerts.filter((a) => !hidden.has(a.id)).slice(0, window.innerWidth < 760 ? 1 : 2)

  return (
    <div className="alerts">
      <AnimatePresence>
        {visible.map((a, i) => (
          <motion.div
            key={a.id}
            layout
            className={`alert ${a.tone}`}
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
            transition={{ delay: 2.2 + i * 0.15, type: 'spring', stiffness: 300, damping: 26 }}
          >
            <span className="alert-icon">{a.tone === 'spark' ? '⚡' : a.tone === 'risk' ? '!' : a.tone === 'sync' ? '◆' : '◌'}</span>
            <button className="alert-text" onClick={() => a.area && select(a.area)}>
              {a.text}
            </button>
            <button className="alert-x" onClick={() => setHidden(new Set(hidden).add(a.id))} aria-label="Dismiss">
              ✕
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
