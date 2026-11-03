import { useBrainCtx } from '../brainContext'
import { labelEls } from '../neural/fx'
import { useStore } from '../store'

const reg = (key: string) => (el: HTMLElement | null) => {
  if (el) labelEls[key] = el
  else delete labelEls[key]
}

/** DOM labels that the 3D scene positions each frame. */
export function Labels() {
  const brain = useBrainCtx()
  const selected = useStore((s) => s.selected)
  const select = useStore((s) => s.select)
  const focus = brain.areas.find((a) => a.area.id === selected)

  return (
    <div className="labels">
      {brain.areas.map((a) => (
        <button
          key={a.area.id}
          ref={reg(`r:${a.area.id}`)}
          className={`region-label ${selected === a.area.id ? 'on' : ''} ${a.dormant ? 'dormant' : ''}`}
          style={{ '--c': a.area.color, opacity: 0 } as React.CSSProperties}
          onClick={() => select(selected === a.area.id ? null : a.area.id)}
        >
          <b>{a.area.name}</b>
          <span>
            LV {a.level} · {a.dormant ? 'DORMANT' : a.stageName.toUpperCase()}
          </span>
        </button>
      ))}
      {focus?.habits.map((s) => (
        <div
          key={s.habit.id}
          ref={reg(`n:${s.habit.id}`)}
          className={`neuron-label ${s.atRisk ? 'risk' : ''} ${s.hardwired ? 'gold' : ''}`}
          style={{ opacity: 0 }}
        >
          {s.habit.name}
          <i>{Math.round(s.momentum)}%</i>
        </div>
      ))}
    </div>
  )
}
