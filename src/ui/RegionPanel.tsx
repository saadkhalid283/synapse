import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useBrainCtx } from '../brainContext'
import { WIRE_DAYS, type AreaStats, type HabitStats } from '../engine/brain'
import { addDays, weekday } from '../engine/dates'
import { PALETTE } from '../engine/demo'
import { useStore } from '../store'
import { burst } from './Bursts'
import { status } from './Dock'
import { fireSound } from './sound'

const path = (vals: number[], w: number, h: number, max: number, pad = 2) =>
  vals
    .map((v, i) => {
      const x = (i / Math.max(1, vals.length - 1)) * w
      const y = h - pad - (Math.min(v, max) / max) * (h - pad * 2)
      return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

function Spark({ vals, color }: { vals: number[]; color: string }) {
  const d = path(vals, 120, 34, 100)
  return (
    <svg className="sparkline" viewBox="0 0 120 34" preserveAspectRatio="none">
      <motion.path d={`${d} L120,34 L0,34 Z`} fill={color} opacity={0.12} initial={{ opacity: 0 }} animate={{ opacity: 0.12 }} />
      <motion.path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.2, ease: 'easeOut' }}
      />
    </svg>
  )
}

function Milestones({ s, color }: { s: HabitStats; color: string }) {
  const toggle = useStore((st) => st.toggleMilestone)
  const ms = s.habit.milestones ?? []
  const done = ms.filter((m) => m.done).length
  return (
    <div className="ms">
      <div className="ms-head">
        <span className="eyebrow">GOALS</span>
        <span className="mono dim">
          {done}/{ms.length}
        </span>
      </div>
      <div className="ms-bar">
        <motion.i style={{ background: color }} animate={{ width: `${(done / ms.length) * 100}%` }} />
      </div>
      {ms.map((m) => (
        <button
          key={m.id}
          className={`ms-item ${m.done ? 'on' : ''}`}
          onClick={(e) => {
            const nowDone = toggle(s.habit.id, m.id)
            if (nowDone) {
              const r = e.currentTarget.getBoundingClientRect()
              burst({ x: r.left + 12, y: r.top + r.height / 2, color, text: 'MILESTONE', big: true })
              fireSound(0, false, true)
            }
          }}
        >
          <i>{m.done && '■'}</i>
          {m.text}
        </button>
      ))}
    </div>
  )
}

function NeuronCard({ s, color, i }: { s: HabitStats; color: string; i: number }) {
  const edit = useStore((st) => st.edit)
  const st = status(s)
  const left = Math.max(0, Math.ceil((1 - s.wired) * WIRE_DAYS))
  const h = s.habit
  return (
    <motion.div
      className="ncard"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.05 * i, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="ncard-top">
        <div>
          <h4>{h.name}</h4>
          <span className={`chip ${st.tone}`}>{st.text}</span>
        </div>
        <div className="big-num" style={{ color }}>
          {Math.round(s.momentum)}
          <small>%</small>
        </div>
      </div>
      <Spark vals={s.momentumSeries} color={color} />
      <div className="wire">
        <div className="wire-bar">
          <motion.i
            style={{ background: s.hardwired ? 'linear-gradient(90deg,#ffb84d,#ffe9a8)' : color }}
            initial={{ width: 0 }}
            animate={{ width: `${s.wired * 100}%` }}
            transition={{ duration: 1.2, delay: 0.2 }}
          />
        </div>
        <span className="mono">
          {s.hardwired ? 'HARDWIRED · runs on autopilot' : s.wired >= 1 ? 'Wired, needs momentum ≥55% to lock' : `~${left} strong days to hardwire`}
        </span>
      </div>
      <dl className="facts">
        <div>
          <dt>Chain</dt>
          <dd>{s.chain}d</dd>
        </div>
        <div>
          <dt>Lifetime</dt>
          <dd>
            {Math.round(s.total)} {h.unit || 'fires'}
          </dd>
        </div>
        <div>
          <dt>Signal</dt>
          <dd>{s.todayLog ? 'Charged today' : s.fadesIn === 0 ? 'Below line' : `Fades in ${s.fadesIn}d`}</dd>
        </div>
      </dl>
      {!!h.milestones?.length && <Milestones s={s} color={color} />}
      <p className="micro-note">
        <b>μ</b> {h.micro || 'No micro version set'}
        <button onClick={() => edit(h.id)}>EDIT</button>
      </p>
    </motion.div>
  )
}

function Echo({ a }: { a: AreaStats }) {
  const { you, echo, gap, baseline } = a.echo
  const max = Math.max(you[29], echo[29], 1) * 1.08
  const W = 320
  const H = 170
  const ahead = gap >= 0
  return (
    <div className="echo">
      <div className="echo-head">
        <motion.div
          className={`echo-gap ${ahead ? 'ahead' : 'behind'}`}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        >
          {ahead ? '+' : '−'}
          {Math.abs(gap).toFixed(1)}
          <small>days</small>
        </motion.div>
        <p>
          {ahead ? 'You are ahead of your Echo.' : 'Your Echo is pulling away.'}
          <span>
            {baseline
              ? 'Baseline Echo runs at a steady 70% pace until you set a record.'
              : 'Your Echo is the best 30-day stretch you have ever had in this region.'}
          </span>
        </p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="echo-chart">
        {[0.25, 0.5, 0.75].map((g) => (
          <line key={g} x1="0" x2={W} y1={H * g} y2={H * g} className="grid" />
        ))}
        <motion.path
          d={path(echo, W, H, max, 6)}
          className="ghost-line"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.6, ease: 'easeInOut' }}
        />
        <motion.path
          d={`${path(you, W, H, max, 6)} L${W},${H} L0,${H} Z`}
          fill={a.area.color}
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.12 }}
          transition={{ delay: 0.8 }}
        />
        <motion.path
          d={path(you, W, H, max, 6)}
          fill="none"
          stroke={a.area.color}
          strokeWidth="2.4"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.6, ease: 'easeInOut', delay: 0.2 }}
        />
        <motion.circle
          cx={W}
          cy={H - 6 - (Math.min(you[29], max) / max) * (H - 12)}
          r="5"
          fill={a.area.color}
          initial={{ scale: 0 }}
          animate={{ scale: [0, 1.6, 1] }}
          transition={{ delay: 1.8 }}
        />
      </svg>
      <div className="legend mono">
        <span style={{ color: a.area.color }}>━ YOU · last 30 days</span>
        <span className="dim">┅ ECHO</span>
      </div>
    </div>
  )
}

function Eeg({ a }: { a: AreaStats }) {
  const W = 320
  const H = 90
  // EEG-style trace: daily activity modulated by a fast carrier so it reads like a brain signal.
  const pts: string[] = []
  const N = a.eeg.length * 8
  for (let i = 0; i < N; i++) {
    const v = a.eeg[Math.floor(i / 8)]
    const amp = 6 + v * 34
    const y = H / 2 + Math.sin(i * 1.7) * amp * Math.sin((i % 8) * 0.4 + 0.3)
    pts.push(`${i ? 'L' : 'M'}${((i / (N - 1)) * W).toFixed(1)},${y.toFixed(1)}`)
  }
  const days = a.habits.length
    ? a.habits[0].credits.map((_, i) => a.habits.reduce((s, h) => s + h.credits[i], 0) / a.habits.length)
    : new Array(91).fill(0)
  const brain = useBrainCtx()
  return (
    <div className="eeg">
      <p className="eyebrow">30-DAY SIGNAL</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="eeg-chart" preserveAspectRatio="none">
        <motion.path
          d={pts.join(' ')}
          fill="none"
          stroke={a.area.color}
          strokeWidth="1.2"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 2.2, ease: 'linear' }}
        />
      </svg>
      <p className="eyebrow">13-WEEK ACTIVITY</p>
      <div className="heat">
        {days.map((v, i) => (
          <motion.i
            key={i}
            title={`${weekday(addDays(brain.today, i - 90))} ${addDays(brain.today, i - 90)}`}
            style={{ background: v > 0 ? a.area.color : undefined, opacity: v > 0 ? 0.25 + v * 0.75 : 1 }}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: i * 0.006 }}
          />
        ))}
      </div>
    </div>
  )
}

function RegionEdit({ a, done }: { a: AreaStats; done: () => void }) {
  const { updateArea, deleteArea } = useStore.getState()
  const [name, setName] = useState(a.area.name)
  const [confirm, setConfirm] = useState(false)
  return (
    <motion.div className="region-edit" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
      <label className="field">
        <span>Region name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="field">
        <span>Colour</span>
        <div className="swatches">
          {PALETTE.map((c) => (
            <button key={c} className={c === a.area.color ? 'on' : ''} style={{ background: c }} onClick={() => updateArea(a.area.id, { color: c })} aria-label={`Colour ${c}`} />
          ))}
        </div>
      </div>
      <div className="editor-actions">
        <button
          className="danger"
          onClick={() => {
            if (!confirm) return setConfirm(true)
            deleteArea(a.area.id)
          }}
        >
          {confirm ? `Delete region and its ${a.habits.length} habits?` : 'Delete region'}
        </button>
        <span className="spacer" />
        <button
          className="primary"
          onClick={() => {
            if (name.trim()) updateArea(a.area.id, { name: name.trim() })
            done()
          }}
        >
          Save
        </button>
      </div>
    </motion.div>
  )
}

const TABS = ['Neurons', 'Echo', 'Signal'] as const

export function RegionPanel() {
  const brain = useBrainCtx()
  const selected = useStore((s) => s.selected)
  const select = useStore((s) => s.select)
  const edit = useStore((s) => s.edit)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Neurons')
  const [editing, setEditing] = useState(false)
  const a = brain.areas.find((x) => x.area.id === selected)

  return (
    <AnimatePresence>
      {a && (
        <motion.aside
          key={a.area.id}
          className="panel region"
          style={{ '--c': a.area.color } as React.CSSProperties}
          initial={{ opacity: 0, x: 60, filter: 'blur(8px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, x: 60, filter: 'blur(8px)' }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        >
          <button className="close" onClick={() => select(null)} aria-label="Close region">
            ✕
          </button>
          <p className="eyebrow">REGION · {a.dormant ? 'DORMANT' : a.stageName.toUpperCase()}</p>
          <div className="region-head">
            <h2 className="region-title">{a.area.name}</h2>
            <button className="mono region-edit-btn" onClick={() => setEditing(!editing)}>
              {editing ? 'CLOSE' : 'EDIT'}
            </button>
          </div>
          <AnimatePresence>{editing && <RegionEdit key="edit" a={a} done={() => setEditing(false)} />}</AnimatePresence>
          <div className="region-stats">
            <div>
              <b>{Math.round(a.charge)}%</b>
              <span>charge</span>
            </div>
            <div>
              <b>LV {a.level}</b>
              <span>{a.xp} xp</span>
            </div>
            <div>
              <b>
                {a.firedToday}/{a.habits.length}
              </b>
              <span>fired today</span>
            </div>
          </div>
          <div className="xp-bar">
            <motion.i initial={{ width: 0 }} animate={{ width: `${a.levelProgress * 100}%` }} transition={{ duration: 1 }} />
          </div>
          {a.dormant && <p className="warn-note">This region is going dormant. One fire here today starts waking it up.</p>}
          {brain.sparkAreaId === a.area.id && !brain.sparkAbsorbed && (
            <p className="spark-note">⚡ Today's Spark is drifting here. Your next fire in {a.area.name} earns 2× XP.</p>
          )}
          <nav className="tabs">
            {TABS.map((t) => (
              <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>
                {t}
                {t === tab && <motion.span layoutId="tab-ink" className="ink" />}
              </button>
            ))}
          </nav>
          <div className="tab-body">
            {tab === 'Neurons' && (
              <>
                {a.habits.map((s, i) => (
                  <NeuronCard key={s.habit.id} s={s} color={a.area.color} i={i} />
                ))}
                {!a.habits.length && <p className="empty">No neurons in this region yet.</p>}
              </>
            )}
            {tab === 'Echo' && <Echo a={a} />}
            {tab === 'Signal' && <Eeg a={a} />}
          </div>
          <button className="grow" onClick={() => edit('new')}>
            + GROW A NEURON HERE
          </button>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
