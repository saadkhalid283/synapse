import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { dayKey } from '../engine/dates'
import { AREA_PRESETS, PALETTE, uid } from '../engine/demo'
import { useStore } from '../store'

const LINES = [
  ['Every habit is a neuron.', 'Doing it fires a signal through your mind.'],
  ['Consistency is myelin.', 'Pathways you use thicken. Ones you neglect get pruned.'],
  ['66 days to hardwire.', 'Keep a pathway strong and it turns gold, running on autopilot.'],
]

export function Onboarding() {
  const onboarded = useStore((s) => s.onboarded)
  const { loadDemo, setAreas, edit } = useStore.getState()
  const [step, setStep] = useState(0)
  const [picked, setPicked] = useState<string[]>(['Body', 'Mind', 'Craft'])
  const [custom, setCustom] = useState('')

  const toggle = (n: string) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]))
  const start = () => {
    const today = dayKey()
    setAreas(picked.map((name, i) => ({ id: uid(), name, color: PALETTE[i % PALETTE.length], createdAt: today })))
    setTimeout(() => edit('new'), 900)
  }

  return (
    <AnimatePresence>
      {!onboarded && (
        <motion.div className="onboard" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.8 } }}>
          <AnimatePresence mode="wait">
            {step === 0 ? (
              <motion.div
                key="intro"
                className="onboard-card"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -30 }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.6 }}
              >
                <motion.h1
                  className="title-glitch"
                  data-text="SYNAPSE"
                  initial={{ letterSpacing: '0.8em', opacity: 0 }}
                  animate={{ letterSpacing: '0.22em', opacity: 1 }}
                  transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1], delay: 0.8 }}
                >
                  SYNAPSE
                </motion.h1>
                <p className="tagline">Rewire your life, one signal at a time.</p>
                <ul className="lines">
                  {LINES.map(([a, b], i) => (
                    <motion.li key={a} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.6 + i * 0.25 }}>
                      <b>{a}</b> {b}
                    </motion.li>
                  ))}
                </ul>
                <motion.div className="onboard-actions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.5 }}>
                  <button className="primary big" onClick={() => setStep(1)}>
                    Grow my own brain
                  </button>
                  <button className="ghost big" onClick={loadDemo}>
                    Explore a sample brain
                  </button>
                  <button className="link-btn" onClick={() => useStore.getState().setOverlay('account')}>
                    Already synced? Sign in to restore →
                  </button>
                </motion.div>
              </motion.div>
            ) : (
              <motion.div
                key="areas"
                className="onboard-card"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -30 }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              >
                <p className="eyebrow">STEP 1 · MAP YOUR REGIONS</p>
                <h2>Which areas of life are you rewiring?</h2>
                <p className="dim">Each becomes a region of your brain. Pick 3 to 6 for a balanced mind.</p>
                <div className="chips big">
                  {[...AREA_PRESETS, ...picked.filter((p) => !AREA_PRESETS.includes(p))].map((n) => {
                    const i = picked.indexOf(n)
                    return (
                      <motion.button
                        key={n}
                        whileTap={{ scale: 0.92 }}
                        className={`area-chip ${i >= 0 ? 'on' : ''}`}
                        style={{ '--c': i >= 0 ? PALETTE[i % PALETTE.length] : '#7d8aa8' } as React.CSSProperties}
                        onClick={() => toggle(n)}
                      >
                        {n}
                      </motion.button>
                    )
                  })}
                  <span className="new-area">
                    <input
                      value={custom}
                      onChange={(e) => setCustom(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && custom.trim()) {
                          setPicked([...picked, custom.trim()])
                          setCustom('')
                        }
                      }}
                      placeholder="+ your own"
                    />
                  </span>
                </div>
                <div className="onboard-actions">
                  <button className="ghost" onClick={() => setStep(0)}>
                    Back
                  </button>
                  <button className="primary big" disabled={!picked.length} onClick={start}>
                    Initialize {picked.length} region{picked.length === 1 ? '' : 's'}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function BootOverlay() {
  const [done, setDone] = useState(false)
  return (
    <AnimatePresence>
      {!done && (
        <motion.div className="boot" exit={{ opacity: 0, transition: { duration: 0.6 } }}>
          <motion.div className="boot-scan" initial={{ top: '-10%' }} animate={{ top: '110%' }} transition={{ duration: 1.4, ease: 'easeInOut' }} />
          <motion.p
            className="mono"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 0] }}
            transition={{ duration: 1.5, times: [0, 0.15, 0.8, 1] }}
            onAnimationComplete={() => setDone(true)}
          >
            NEURAL SYNC <BootCount />
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function BootCount() {
  const [n, setN] = useState(0)
  useEffect(() => {
    const t0 = performance.now()
    let raf = 0
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / 1100)
      setN(Math.round(k * 100))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <b>{String(n).padStart(3, '0')}%</b>
}
