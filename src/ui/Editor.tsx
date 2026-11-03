import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { PALETTE, uid } from '../engine/demo'
import type { Milestone, Slot } from '../engine/types'
import { useStore } from '../store'

const FREQ = [7, 6, 5, 4, 3, 2, 1]

interface Template {
  name: string
  target: number
  unit: string
  micro: string
  perWeek: number
  slot: Slot
}
const t = (name: string, target: number, unit: string, micro: string, perWeek = 7, slot: Slot = 'any'): Template => ({ name, target, unit, micro, perWeek, slot })

/** One-tap starting points, matched to a region by keyword. */
const TEMPLATES: [RegExp, Template[]][] = [
  [/body|health|fit/i, [t('Walk', 8000, 'steps', 'Walk 5 minutes'), t('Workout', 30, 'min', '10 push-ups', 4, 'morning'), t('Drink water', 8, 'glasses', 'One glass now'), t('Sleep by 11', 1, '', 'Screens off at 11', 7, 'night')]],
  [/mind|spirit|faith|soul/i, [t('Meditate', 10, 'min', 'Three slow breaths', 7, 'morning'), t('Journal', 1, 'page', 'Write one line', 7, 'night'), t('Gratitude', 3, 'things', 'Name one thing', 7, 'night')]],
  [/learn|study|read|school|uni/i, [t('Read', 20, 'pages', 'Read one page', 7, 'night'), t('Online course', 30, 'min', 'Watch one lesson', 5), t('Flashcards', 20, 'cards', 'Review five cards')]],
  [/career|work|job/i, [t('Deep work', 90, 'min', '25 focused minutes', 5, 'morning'), t('Networking', 1, 'message', 'Send one message', 3), t('Skill practice', 30, 'min', 'One exercise', 5)]],
  [/wealth|money|financ|trad/i, [t('Track spending', 1, '', 'Log one purchase', 7, 'night'), t('Save', 1, 'transfer', 'Move any amount', 1), t('Market study', 20, 'min', 'Read one article', 5)]],
  [/create|craft|art|music|content/i, [t('Create', 30, 'min', 'Make one small thing', 5), t('Post content', 1, 'post', 'Draft one post', 3), t('Practice instrument', 20, 'min', 'Play one song')]],
  [/bond|family|friend|social|love/i, [t('Call family', 1, 'call', 'Send a voice note', 3), t('Quality time', 30, 'min', 'One real conversation', 2)]],
]
const fallback = [t('Read', 20, 'pages', 'Read one page'), t('Walk', 8000, 'steps', 'Walk 5 minutes'), t('Meditate', 10, 'min', 'Three slow breaths')]

function Form({ id }: { id: string | 'new' }) {
  const { areas, habits, selected, saveHabit, deleteHabit, addArea, edit } = useStore.getState()
  const existing = habits.find((h) => h.id === id)
  const [name, setName] = useState(existing?.name ?? '')
  const [areaId, setAreaId] = useState(existing?.areaId ?? selected ?? areas[0]?.id ?? '')
  const [target, setTarget] = useState(existing?.target ?? 1)
  const [unit, setUnit] = useState(existing?.unit ?? '')
  const [micro, setMicro] = useState(existing?.micro ?? '')
  const [perWeek, setPerWeek] = useState(existing?.perWeek ?? 7)
  const [slot, setSlot] = useState<Slot>(existing?.slot ?? 'any')
  const [after, setAfter] = useState(existing?.after ?? '')
  const [milestones, setMilestones] = useState<Milestone[]>(existing?.milestones ?? [])
  const [goal, setGoal] = useState('')
  const [newArea, setNewArea] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const areaList = useStore((s) => s.areas)

  const createArea = () => {
    if (!newArea.trim()) return
    const aid = addArea(newArea.trim(), PALETTE[areaList.length % PALETTE.length])
    setAreaId(aid)
    setNewArea('')
  }

  const valid = name.trim() && areaId && target > 0
  const save = () => {
    if (!valid) return
    saveHabit({
      id: existing?.id, name: name.trim(), areaId, target, unit: unit.trim(), micro: micro.trim(), perWeek,
      slot, after: after || undefined, milestones,
    })
    edit(null)
  }

  return (
    <motion.form
      className="panel editor"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
      initial={{ opacity: 0, scale: 0.92, y: 30 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: 20 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      onClick={(e) => e.stopPropagation()}
    >
      <p className="eyebrow">{existing ? 'RETUNE NEURON' : 'GROW A NEURON'}</p>
      {!existing && (
        <div className="field">
          <span>Quick start · tap a template</span>
          <div className="chips templates">
            {(TEMPLATES.find(([re]) => re.test(areaList.find((a) => a.id === areaId)?.name ?? ''))?.[1] ?? fallback).map((tp) => (
              <button
                type="button"
                key={tp.name}
                className={`freq ${name === tp.name ? 'on' : ''}`}
                onClick={() => {
                  setName(tp.name)
                  setTarget(tp.target)
                  setUnit(tp.unit)
                  setMicro(tp.micro)
                  setPerWeek(tp.perWeek)
                  setSlot(tp.slot)
                }}
              >
                {tp.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="field">
        <span>Habit</span>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Read, run, meditate, practise guitar…" />
      </label>

      <div className="field">
        <span>Region</span>
        <div className="chips">
          {areaList.map((a) => (
            <button
              type="button"
              key={a.id}
              className={`area-chip ${a.id === areaId ? 'on' : ''}`}
              style={{ '--c': a.color } as React.CSSProperties}
              onClick={() => setAreaId(a.id)}
            >
              {a.name}
            </button>
          ))}
          <span className="new-area">
            <input
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  createArea()
                }
              }}
              placeholder="+ new region"
            />
            {newArea && (
              <button type="button" onClick={createArea}>
                ADD
              </button>
            )}
          </span>
        </div>
      </div>

      <div className="field-row">
        <label className="field">
          <span>Full fire =</span>
          <input type="number" min={0.1} step="any" value={target} onChange={(e) => setTarget(Number(e.target.value))} />
        </label>
        <label className="field">
          <span>Unit (optional)</span>
          <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="pages, km, min" />
        </label>
      </div>

      <label className="field">
        <span>Micro version · keeps the pathway alive on bad days</span>
        <input value={micro} onChange={(e) => setMicro(e.target.value)} placeholder="Read one page" />
      </label>

      <div className="field">
        <span>Rhythm</span>
        <div className="chips">
          {FREQ.map((f) => (
            <button type="button" key={f} className={`freq ${f === perWeek ? 'on' : ''}`} onClick={() => setPerWeek(f)}>
              {f === 7 ? 'Daily' : `${f}×/wk`}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>Time of day</span>
        <div className="chips">
          {(['any', 'morning', 'day', 'night'] as const).map((k) => (
            <button type="button" key={k} className={`freq ${k === slot ? 'on' : ''}`} onClick={() => setSlot(k)}>
              {k}
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span>Chain · comes right after</span>
        <select value={after} onChange={(e) => setAfter(e.target.value)}>
          <option value="">Not chained</option>
          {habits
            .filter((h) => h.id !== existing?.id)
            .map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
        </select>
      </label>

      <div className="field">
        <span>Goals · milestones with an end point</span>
        <ul className="ms-edit">
          {milestones.map((m) => (
            <li key={m.id}>
              <span>{m.text}</span>
              <button type="button" onClick={() => setMilestones(milestones.filter((x) => x.id !== m.id))} aria-label="Remove">
                ✕
              </button>
            </li>
          ))}
        </ul>
        <span className="new-area wide">
          <input
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                if (goal.trim()) setMilestones([...milestones, { id: uid(), text: goal.trim(), done: false }])
                setGoal('')
              }
            }}
            placeholder="+ add a milestone, press Enter"
          />
        </span>
      </div>

      <div className="editor-actions">
        {existing && (
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (!confirmDel) return setConfirmDel(true)
              deleteHabit(existing.id)
              edit(null)
            }}
          >
            {confirmDel ? 'Tap again to prune' : 'Prune neuron'}
          </button>
        )}
        <span className="spacer" />
        <button type="button" className="ghost" onClick={() => edit(null)}>
          Cancel
        </button>
        <button type="submit" className="primary" disabled={!valid}>
          {existing ? 'Save' : 'Grow it'}
        </button>
      </div>
    </motion.form>
  )
}

export function Editor() {
  const editing = useStore((s) => s.editing)
  const edit = useStore((s) => s.edit)
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && edit(null)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [edit])
  return (
    <AnimatePresence>
      {editing && (
        <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => edit(null)}>
          <Form key={editing} id={editing} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
