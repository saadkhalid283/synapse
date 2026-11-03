import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useState } from 'react'
import { useBrainCtx } from '../brainContext'
import { levelForXp } from '../engine/brain'
import { useStore } from '../store'
import { SyncPill } from './Account'
import { enableReminders, exportBackup, pickBackup, sharePoster } from './extras'

function Count({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => v.toFixed(decimals))
  useEffect(() => {
    const c = animate(mv, value, { duration: 1.4, ease: [0.16, 1, 0.3, 1] })
    return () => c.stop()
  }, [mv, value])
  return <motion.span>{text}</motion.span>
}

function Gauge({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <div className="gauge">
      <span>{label}</span>
      <b>
        <Count value={value} />
        <small>%</small>
      </b>
      <div className="gauge-bar">
        <motion.i
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1], delay: 0.8 }}
        />
      </div>
    </div>
  )
}

export function Hud() {
  const brain = useBrainCtx()
  const sound = useStore((s) => s.sound)
  const { toggleSound, edit, loadDemo, reset, setMode, setOverlay, toggleAmbient, setReminders, importData } = useStore.getState()
  const ambientOn = useStore((s) => s.ambient)
  const remindersOn = useStore((s) => s.reminders)
  const [note, setNote] = useState('')
  const item = (label: string, fn: () => void | Promise<void>, cls = '') => (
    <button
      className={cls}
      onClick={async () => {
        await fn()
        setMenu(false)
      }}
    >
      {label}
    </button>
  )
  const [menu, setMenu] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const level = levelForXp(brain.totalXp)

  return (
    <motion.header
      className="hud"
      initial={{ opacity: 0, y: -30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 1.3, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="brand">
        <span className="pulse-dot" />
        <h1>SYNAPSE</h1>
        <SyncPill />
      </div>
      <div className="hud-stats">
        <Gauge value={brain.charge} label="Neural charge" color="#4fd8e8" />
        <Gauge value={brain.integration} label="Integration" color="#a78bfa" />
        <div className="gauge">
          <span>Mind level {level}</span>
          <b>
            <Count value={brain.totalXp} />
            <small> xp</small>
          </b>
          <div className="gauge-bar ticks" />
        </div>
      </div>
      <div className="hud-actions">
        <button className="icon-btn" onClick={toggleSound} aria-label={sound ? 'Mute' : 'Unmute'} title={sound ? 'Mute' : 'Unmute'}>
          {sound ? (
            <svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /></svg>
          ) : (
            <svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6" /></svg>
          )}
        </button>
        <button className="icon-btn" onClick={() => setMode('quick')} aria-label="Quick fire" title="Quick fire">
          <svg viewBox="0 0 24 24"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg>
        </button>
        <button className="icon-btn accent" onClick={() => edit('new')} aria-label="Grow a neuron" title="Grow a neuron">
          <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
        </button>
        <div className="menu-wrap">
          <button className="icon-btn" onClick={() => setMenu(!menu)} aria-label="Menu">
            <svg viewBox="0 0 24 24"><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.2" /></svg>
          </button>
          <AnimatePresence>
            {menu && (
              <motion.div
                className="menu panel"
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
              >
                <p className="menu-label">VIEW</p>
                {item('Quick fire', () => setMode('quick'))}
                {item('Weekly neural scan', () => setOverlay('scan'))}
                {item('Brain evolution timeline', () => setOverlay('timeline'))}
                {item('Achievements', () => setOverlay('feats'))}
                {item('Share brain poster', () => sharePoster(brain))}
                <p className="menu-label">SETTINGS</p>
                {item(`Ambient sound · ${ambientOn ? 'ON' : 'OFF'}`, toggleAmbient)}
                {item(`Smart reminders · ${remindersOn ? 'ON' : 'OFF'}`, async () => {
                  if (remindersOn) return setReminders(false)
                  const ok = await enableReminders()
                  setReminders(ok)
                  if (!ok) setNote('Notifications are blocked in this browser.')
                })}
                <p className="menu-label">DATA</p>
                {item('Account & cloud sync', () => setOverlay('account'))}
                {item('Export backup (.json)', () => {
                  const { areas, habits, logs } = useStore.getState()
                  exportBackup({ areas, habits, logs })
                })}
                {item('Import backup', async () => {
                  const d = await pickBackup()
                  if (d) importData(d)
                  else setNote('That file is not a SYNAPSE backup.')
                })}
                {item('Load sample brain', loadDemo)}
                {item('About & privacy', () => setOverlay('about'))}
                <button
                  className="danger"
                  onClick={() => {
                    if (!confirm) return setConfirm(true)
                    reset()
                    setConfirm(false)
                    setMenu(false)
                  }}
                >
                  {confirm ? 'Tap again to erase everything' : 'Reset my brain'}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
          {note && (
            <button className="hud-note mono" onClick={() => setNote('')}>
              {note} ✕
            </button>
          )}
        </div>
      </div>
    </motion.header>
  )
}
