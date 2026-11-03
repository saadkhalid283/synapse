import { AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useBrainCtx } from '../brainContext'
import type { HabitStats } from '../engine/brain'
import { addDays, dayKey, prettyDate } from '../engine/dates'
import { currentSlot, logKey, type Slot } from '../engine/types'
import { useStore, type Sheet } from '../store'
import { FOCUS_MINUTES } from './Focus'
import { Orb } from './Orb'
import { tickSound } from './sound'
import { useFire } from './useFire'

export function status(s: HabitStats): { text: string; tone: string } {
  if (s.todayLog?.spark) return { text: 'SPARK ABSORBED', tone: 'spark' }
  if (s.todayLog) return { text: s.todayLog.micro ? 'MICRO-FIRED' : 'FIRED', tone: 'done' }
  if (s.atRisk) return { text: 'AT RISK', tone: 'risk' }
  if (s.hardwired) return { text: 'HARDWIRED', tone: 'gold' }
  if (s.fading) return { text: 'FADING', tone: 'fade' }
  if (s.fadesIn <= 3) return { text: `FADES IN ${s.fadesIn}D`, tone: 'warn' }
  if (s.chain > 1) return { text: `${s.chain} DAY CHAIN`, tone: 'calm' }
  return { text: 'BUILDING', tone: 'calm' }
}

const rank = (s: HabitStats) => (s.todayLog ? 3 : s.atRisk ? 0 : s.fading || s.fadesIn <= 3 ? 1 : 2)
const isPhone = () => window.matchMedia('(max-width: 760px)').matches
const SWIPE = 80

function Row({ s, color, spark, next }: { s: HabitStats; color: string; spark: boolean; next: boolean }) {
  const fire = useFire()
  const { select, edit, unfire, setFocus } = useStore.getState()
  const h = s.habit
  const quantity = h.target > 1 || !!h.unit
  const [value, setValue] = useState(h.target)
  const [open, setOpen] = useState(false)
  const [flash, setFlash] = useState(false)
  const li = useRef<HTMLLIElement>(null)
  const x = useMotionValue(0)
  const fireHint = useTransform(x, [0, SWIPE], [0, 1])
  const microHint = useTransform(x, [-SWIPE, 0], [1, 0])
  const st = status(s)
  const done = !!s.todayLog
  const wasDone = useRef(done)

  // A light sweep runs across the row the moment it fires.
  useEffect(() => {
    if (done && !wasDone.current) {
      setFlash(true)
      setOpen(false)
      const t = setTimeout(() => setFlash(false), 1000)
      wasDone.current = done
      return () => clearTimeout(t)
    }
    wasDone.current = done
  }, [done])

  const doFire = (micro: boolean, at?: HTMLElement | { x: number; y: number }, date?: string) =>
    fire(h.id, micro ? 0 : quantity ? value : 1, micro, at ?? li.current!, date)
  const yesterday = addDays(dayKey(), -1)
  const loggedYesterday = !!useStore((st) => st.logs[logKey(h.id, yesterday)])

  return (
    <motion.li
      ref={li}
      layout="position"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ type: 'spring', stiffness: 380, damping: 34 }}
      className={`row ${done ? 'done' : ''} ${s.atRisk && !done ? 'risk' : ''} ${spark && !done ? 'has-spark' : ''} ${next && !done ? 'next' : ''} ${open ? 'open' : ''} ${flash ? 'flash' : ''}`}
      style={{ '--c': color } as React.CSSProperties}
    >
      {!done && (
        <>
          <motion.span className="row-hint fire" style={{ opacity: fireHint }}>⚡ FIRE</motion.span>
          <motion.span className="row-hint micro" style={{ opacity: microHint }}>μ MICRO</motion.span>
        </>
      )}
      <motion.div
        className="row-face"
        style={{ x }}
        drag={done ? false : 'x'}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.55}
        onDragEnd={(_, info) => {
          if (info.offset.x > SWIPE) doFire(false)
          else if (info.offset.x < -SWIPE) doFire(true)
        }}
      >
        <span className="row-bar" />
        <div
          className="row-main"
          onClick={() => {
            if (isPhone()) {
              tickSound()
              setOpen(!open)
            }
          }}
        >
          <button
            className="row-name"
            onClick={(e) => {
              if (isPhone()) return
              e.stopPropagation()
              select(h.areaId)
            }}
          >
            {h.name}
            {spark && !done && <em className="spark-dot" title="Spark here: 2× XP" />}
          </button>
          <div className="row-meta">
            <span className={`chip ${next && !done ? 'next' : st.tone}`}>{next && !done ? 'NEXT IN CHAIN' : st.text}</span>
            <span className="mono dim desk">{h.perWeek >= 7 ? 'DAILY' : `${h.perWeek}×/WK`}</span>
            <button className="mono dim edit desk" onClick={() => edit(h.id)} aria-label={`Edit ${h.name}`}>
              EDIT
            </button>
          </div>
          <div className="meter">
            <motion.i initial={{ width: 0 }} animate={{ width: `${s.momentum}%` }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }} />
            <span className="mono">{Math.round(s.momentum)}%</span>
          </div>
        </div>
        <div className="row-act">
          {done ? (
            <motion.button
              className="fired"
              initial={{ scale: 0.3, rotate: -90 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 16 }}
              onClick={() => {
                tickSound()
                unfire(h.id)
              }}
              title="Undo"
            >
              <svg viewBox="0 0 24 24" width="20" height="20">
                <path d="M5 12.5 10 17 19 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" />
              </svg>
              <small>UNDO</small>
            </motion.button>
          ) : (
            <>
              {quantity && (
                <label className="qty desk">
                  <input type="number" inputMode="decimal" min={0} value={value} onChange={(e) => setValue(Math.max(0, Number(e.target.value)))} />
                  <span>{h.unit || '×'}</span>
                </label>
              )}
              <button
                className="micro-btn desk"
                title={`Focus ${FOCUS_MINUTES} min, then fire`}
                aria-label={`Start focus session for ${h.name}`}
                onClick={() => setFocus({ habitId: h.id, start: Date.now(), minutes: FOCUS_MINUTES })}
              >
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M12 7v5l3 2M9 2h6M12 4a9 9 0 1 1 0 18 9 9 0 0 1 0-18z" />
                </svg>
              </button>
              <button className="micro-btn desk" title={`Micro-fire: ${h.micro}`} onClick={(e) => doFire(true, e.currentTarget)}>
                μ
              </button>
              <Orb habitId={h.id} color={color} label={`Fire ${h.name}`} onLand={(at) => doFire(false, at)} />
            </>
          )}
        </div>
      </motion.div>

      <AnimatePresence initial={false}>
        {open && !done && (
          <motion.div
            className="row-extra"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="row-extra-inner">
              {quantity && (
                <div className="stepper">
                  <button onClick={() => setValue(Math.max(0, value - (h.target >= 10 ? 5 : 1)))} aria-label="Less">
                    −
                  </button>
                  <span className="mono">
                    {value} <small>{h.unit || '×'}</small>
                  </span>
                  <button onClick={() => setValue(value + (h.target >= 10 ? 5 : 1))} aria-label="More">
                    +
                  </button>
                </div>
              )}
              <div className="extra-btns">
                <button onClick={(e) => doFire(true, e.currentTarget)}>
                  <b>μ</b>
                  <span>{h.micro || 'Micro'}</span>
                </button>
                <button onClick={() => setFocus({ habitId: h.id, start: Date.now(), minutes: FOCUS_MINUTES })}>
                  <b>⏱</b>
                  <span>Focus {FOCUS_MINUTES}m</span>
                </button>
                <button
                  disabled={loggedYesterday}
                  onClick={(e) => doFire(false, e.currentTarget, yesterday)}
                  title="Forgot to log? Count it for yesterday"
                >
                  <b>{loggedYesterday ? '✓' : '↶'}</b>
                  <span>{loggedYesterday ? 'Logged yesterday' : 'Did it yesterday'}</span>
                </button>
                <button onClick={() => select(h.areaId)}>
                  <b>◎</b>
                  <span>Region</span>
                </button>
                <button onClick={() => edit(h.id)}>
                  <b>✎</b>
                  <span>Edit</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  )
}

const ORDER: Sheet[] = ['peek', 'half', 'full']

export function Dock() {
  const brain = useBrainCtx()
  const edit = useStore((s) => s.edit)
  const sheet = useStore((s) => s.sheet)
  const setSheet = useStore((s) => s.setSheet)
  const nextUp = useStore((s) => s.nextUp)
  const now = currentSlot()
  const [slot, setSlot] = useState<Slot | 'all'>('all')
  const colors = Object.fromEntries(brain.areas.map((a) => [a.area.id, a.area.color]))
  const list = Object.values(brain.habits)
    .filter((s) => slot === 'all' || !s.habit.slot || s.habit.slot === 'any' || s.habit.slot === slot)
    .sort((a, b) => rank(a) - rank(b) || b.momentum - a.momentum)
  const pct = brain.totalHabits ? brain.firedToday / brain.totalHabits : 0
  const step = (d: number) => setSheet(ORDER[Math.min(2, Math.max(0, ORDER.indexOf(sheet) + d))])

  return (
    <motion.aside
      className={`panel dock sheet-${sheet}`}
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 1.4, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
    >
      <motion.header
        drag={isPhone() ? 'y' : false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.25}
        onDragEnd={(_, info) => {
          if (info.offset.y < -30 || info.velocity.y < -300) step(1)
          else if (info.offset.y > 30 || info.velocity.y > 300) step(-1)
        }}
        onTap={() => isPhone() && setSheet(sheet === 'full' ? 'half' : sheet === 'half' ? 'full' : 'half')}
      >
        <span className="grab" />
        <div className="dock-title">
          <p className="eyebrow">FIRING SEQUENCE · {prettyDate(brain.today).toUpperCase()}</p>
          <h2>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={brain.firedToday}
                className="count"
                initial={{ y: 18, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -18, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              >
                {brain.firedToday}
              </motion.span>
            </AnimatePresence>
            <span>/{brain.totalHabits} fired</span>
          </h2>
        </div>
        <span className="swipe-tip mono">FLICK ◆ UP TO FIRE</span>
      </motion.header>
      <div className="seq-bar">
        <motion.i animate={{ width: `${pct * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
        {pct === 1 && <b className="mono">FULL SYNC</b>}
      </div>
      <nav className="slot-tabs small">
        {(['all', 'morning', 'day', 'night'] as const).map((k) => (
          <button key={k} className={k === slot ? 'on' : ''} onClick={() => setSlot(k)}>
            {k}
            {k === now && <em>NOW</em>}
          </button>
        ))}
      </nav>
      <ul className="rows">
        <AnimatePresence initial={false}>
          {list.map((s) => (
            <Row
              key={s.habit.id}
              s={s}
              color={colors[s.habit.areaId]}
              spark={brain.sparkAreaId === s.habit.areaId && !brain.sparkAbsorbed}
              next={nextUp === s.habit.id}
            />
          ))}
        </AnimatePresence>
        {!list.length && <li className="empty">No neurons yet. Grow your first one.</li>}
      </ul>
      <button className="grow" onClick={() => edit('new')}>
        + GROW A NEURON
      </button>
    </motion.aside>
  )
}
