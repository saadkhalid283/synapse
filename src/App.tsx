import { useEffect, useMemo } from 'react'
import { BrainContext } from './brainContext'
import { snapshotAt } from './engine/scan'
import Scene from './neural/Scene'
import { useBrain, useStore } from './store'
import { Account } from './ui/Account'
import { Alerts } from './ui/Alerts'
import { Bursts } from './ui/Bursts'
import { Dock } from './ui/Dock'
import { Editor } from './ui/Editor'
import { ambient, checkReminders } from './ui/extras'
import { Focus } from './ui/Focus'
import { Flights } from './ui/Flights'
import { Hud } from './ui/Hud'
import { About, InstallHint } from './ui/Install'
import { Toast } from './ui/Toast'
import { Labels } from './ui/Labels'
import { BootOverlay, Onboarding } from './ui/Onboarding'
import { Overlays } from './ui/Overlays'
import { QuickFire } from './ui/QuickFire'
import { RegionPanel } from './ui/RegionPanel'

export default function App() {
  const live = useBrain()
  const onboarded = useStore((s) => s.onboarded)
  const selected = useStore((s) => s.selected)
  const timeline = useStore((s) => s.timeline)
  const overlay = useStore((s) => s.overlay)
  const areas = useStore((s) => s.areas)
  const habits = useStore((s) => s.habits)
  const logs = useStore((s) => s.logs)
  const ambientOn = useStore((s) => s.ambient)
  const reminders = useStore((s) => s.reminders)
  const lastScan = useStore((s) => s.lastScan)

  // While scrubbing the timeline, the whole app shows the brain as it was that day.
  const brain = useMemo(
    () => (timeline && overlay === 'timeline' ? snapshotAt(areas, habits, logs, timeline) : live),
    [timeline, overlay, areas, habits, logs, live],
  )
  const replaying = overlay === 'timeline'

  useEffect(() => {
    // Browsers only allow audio after a gesture, so start on the first tap.
    const start = () => ambient(ambientOn, live.charge)
    start()
    window.addEventListener('pointerdown', start, { once: true })
    return () => window.removeEventListener('pointerdown', start)
  }, [ambientOn, live.charge])

  useEffect(() => {
    if (!reminders) return
    checkReminders(live)
    const t = setInterval(() => checkReminders(live), 30 * 60_000)
    return () => clearInterval(t)
  }, [reminders, live])

  // Sunday is scan day.
  useEffect(() => {
    if (onboarded && new Date().getDay() === 0 && lastScan !== live.today && live.totalHabits) {
      useStore.getState().markScan(live.today)
      setTimeout(() => useStore.getState().setOverlay('scan'), 3200)
    }
  }, [onboarded, lastScan, live.today, live.totalHabits])

  return (
    <BrainContext.Provider value={brain}>
      <div className={`app ${selected ? 'has-region' : ''} ${replaying ? 'replaying' : ''}`}>
        <Scene />
        {onboarded && (
          <>
            <Labels />
            <Hud />
            {!replaying && <Alerts />}
            {!replaying && <Dock />}
            {!replaying && <RegionPanel />}
            <QuickFire />
            <Focus />
            <Overlays />
          </>
        )}
        <Account />
        <About />
        {onboarded && <Toast />}
        {onboarded && <InstallHint />}
        <Editor />
        <Onboarding />
        <Flights />
        <Bursts />
        <BootOverlay />
      </div>
    </BrainContext.Provider>
  )
}
