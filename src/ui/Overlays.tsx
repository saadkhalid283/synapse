import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useBrainCtx } from '../brainContext'
import { achievements } from '../engine/achievements'
import { addDays, diffDays, prettyDate } from '../engine/dates'
import { weeklyScan } from '../engine/scan'
import { useStore } from '../store'

function Sheet({ title, eyebrow, children, wide }: { title: string; eyebrow: string; children: React.ReactNode; wide?: boolean }) {
  const setOverlay = useStore((s) => s.setOverlay)
  return (
    <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOverlay(null)}>
      <motion.section
        className={`panel sheet ${wide ? 'wide' : ''}`}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        transition={{ ease: [0.16, 1, 0.3, 1], duration: 0.5 }}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="close" onClick={() => setOverlay(null)} aria-label="Close">
          ✕
        </button>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="sheet-title">{title}</h2>
        {children}
      </motion.section>
    </motion.div>
  )
}

function ScanSheet() {
  const brain = useBrainCtx()
  const { areas, habits, logs } = useStore.getState()
  const scan = useMemo(() => weeklyScan(areas, habits, logs, brain.today), [areas, habits, logs, brain.today])
  const fireDelta = scan.firesThisWeek - scan.firesLastWeek
  return (
    <Sheet eyebrow={`WEEKLY NEURAL SCAN · ${prettyDate(addDays(brain.today, -6)).toUpperCase()} TO TODAY`} title="What rewired this week" wide>
      <motion.div className="scan-sweep" initial={{ top: '0%' }} animate={{ top: '100%' }} transition={{ duration: 1.6, ease: 'easeInOut' }} />
      <div className="scan-kpis">
        <div>
          <b>{scan.firesThisWeek}</b>
          <span>fires this week</span>
          <em className={fireDelta >= 0 ? 'up' : 'down'}>
            {fireDelta >= 0 ? '▲' : '▼'} {Math.abs(fireDelta)} vs last week
          </em>
        </div>
        <div>
          <b>{scan.best ? scan.best.area.name : '—'}</b>
          <span>strongest gain</span>
          {scan.best && <em className="up">▲ {scan.best.delta.toFixed(1)} pts</em>}
        </div>
        <div>
          <b>{scan.worst ? scan.worst.area.name : '—'}</b>
          <span>biggest decay</span>
          {scan.worst && <em className={scan.worst.delta < 0 ? 'down' : 'up'}>{scan.worst.delta < 0 ? '▼' : '▲'} {Math.abs(scan.worst.delta).toFixed(1)} pts</em>}
        </div>
      </div>
      <div className="scan-rows">
        {scan.regions.map((r, i) => (
          <motion.div
            key={r.area.id}
            className="scan-row"
            style={{ '--c': r.area.color } as React.CSSProperties}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.4 + i * 0.08 }}
          >
            <span className="scan-name">{r.area.name}</span>
            <div className="scan-bars">
              <i className="prev" style={{ width: `${r.prev}%` }} />
              <motion.i className="now" initial={{ width: `${r.prev}%` }} animate={{ width: `${r.now}%` }} transition={{ delay: 0.8 + i * 0.08, duration: 1 }} />
            </div>
            <span className={`mono ${r.delta >= 0 ? 'up' : 'down'}`}>
              {r.delta >= 0 ? '+' : '−'}
              {Math.abs(r.delta).toFixed(1)}
            </span>
          </motion.div>
        ))}
      </div>
      {scan.focus && (
        <div className="scan-focus">
          <span className="eyebrow">FOCUS FOR NEXT WEEK</span>
          <p>
            <b>{scan.focus.habit.name}</b> is your weakest pathway at {Math.round(scan.focus.momentum)}%. Fire it {Math.min(7, scan.focus.habit.perWeek)}× next week, even the micro version: <em>{scan.focus.habit.micro || 'the smallest step'}</em>.
          </p>
        </div>
      )}
      {!!scan.newlyHardwired.length && (
        <p className="scan-gold">◆ Newly hardwired: {scan.newlyHardwired.map((s) => s.habit.name).join(', ')}</p>
      )}
    </Sheet>
  )
}

function FeatsSheet() {
  const brain = useBrainCtx()
  const { habits, logs } = useStore.getState()
  const list = achievements(brain, habits, logs)
  const got = list.filter((a) => a.unlocked).length
  return (
    <Sheet eyebrow={`STRUCTURES · ${got}/${list.length} BUILT`} title="Achievements" wide>
      <p className="dim sheet-sub">Each unlock becomes a permanent gold structure orbiting your core.</p>
      <div className="feats">
        {list.map((a, i) => (
          <motion.div
            key={a.id}
            className={`feat ${a.unlocked ? 'on' : ''}`}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.04 }}
          >
            <i>{a.unlocked ? '◆' : '◇'}</i>
            <b>{a.name}</b>
            <span>{a.desc}</span>
          </motion.div>
        ))}
      </div>
    </Sheet>
  )
}

/** Scrubber that replays the brain from the first habit to today. */
function TimelineBar() {
  const brain = useBrainCtx()
  const habits = useStore((s) => s.habits)
  const timeline = useStore((s) => s.timeline)
  const setTimeline = useStore((s) => s.setTimeline)
  const setOverlay = useStore((s) => s.setOverlay)
  const first = habits.reduce((a, h) => (h.createdAt < a ? h.createdAt : a), brain.today)
  const span = Math.max(1, diffDays(first, brain.today))
  const day = timeline ? diffDays(first, timeline) : span
  const [playing, setPlaying] = useState(false)
  const dayRef = useRef(day)
  dayRef.current = day

  useEffect(() => {
    if (!timeline) setTimeline(first)
    setPlaying(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => {
      const d = dayRef.current + 1
      if (d >= span) {
        setPlaying(false)
        setTimeline(brain.today)
      } else setTimeline(addDays(first, d))
    }, Math.max(60, 4000 / span))
    return () => clearInterval(t)
  }, [playing, span, first, brain.today, setTimeline])

  return (
    <motion.div className="panel timeline" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}>
      <button className="tl-play" onClick={() => (day >= span ? (setTimeline(first), setPlaying(true)) : setPlaying(!playing))}>
        {playing ? '❚❚' : '▶'}
      </button>
      <div className="tl-main">
        <div className="tl-head">
          <span className="eyebrow">BRAIN EVOLUTION · DAY {day + 1} OF {span + 1}</span>
          <span className="mono">{prettyDate(timeline ?? brain.today)}</span>
        </div>
        <input
          type="range"
          min={0}
          max={span}
          value={day}
          onChange={(e) => {
            setPlaying(false)
            setTimeline(addDays(first, Number(e.target.value)))
          }}
        />
        <div className="tl-stats mono">
          <span>CHARGE {Math.round(brain.charge)}%</span>
          <span>INTEGRATION {Math.round(brain.integration)}%</span>
          <span>{brain.totalXp} XP</span>
        </div>
      </div>
      <button className="tl-close" onClick={() => setOverlay(null)}>
        DONE
      </button>
    </motion.div>
  )
}

export function Overlays() {
  const overlay = useStore((s) => s.overlay)
  return (
    <AnimatePresence>
      {overlay === 'scan' && <ScanSheet key="scan" />}
      {overlay === 'feats' && <FeatsSheet key="feats" />}
      {overlay === 'timeline' && <TimelineBar key="tl" />}
    </AnimatePresence>
  )
}
