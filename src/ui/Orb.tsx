import { motion, useMotionValue, useTransform } from 'motion/react'
import { useRef, useState } from 'react'
import { view } from '../neural/fx'
import { launch } from './Flights'
import { buzz, chargeSound } from './sound'

const FLICK_DISTANCE = 60
const FLICK_SPEED = 450

/**
 * A neuron node you throw into the brain: flick it upward, or tap it, and it flies
 * into this habit's neuron in the 3D scene. `onLand` fires the habit on impact.
 */
export function Orb({ habitId, color, label, onLand }: {
  habitId: string
  color: string
  label: string
  onLand: (at: { x: number; y: number }) => void
}) {
  const [flying, setFlying] = useState(false)
  const el = useRef<HTMLButtonElement>(null)
  const stop = useRef<() => void>(() => {})
  const y = useMotionValue(0)
  const x = useMotionValue(0)
  const lift = useTransform(y, [-FLICK_DISTANCE, 0], [1, 0], { clamp: true })
  const scale = useTransform(lift, [0, 1], [1, 1.35])
  const glow = useTransform(lift, (l) => `0 0 ${6 + l * 22}px ${color}`)

  const throwIt = (from?: { x: number; y: number }) => {
    if (flying || !el.current) return
    stop.current()
    const r = el.current.getBoundingClientRect()
    const start = from ?? { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    // Aim at the habit's own neuron; if it's hidden, aim at the core area of the brain.
    const target = view.project(`n:${habitId}`)
    const visible = target && target.y > 60 && target.y < start.y - 40
    const to = visible ? target : { x: window.innerWidth / 2, y: Math.max(120, start.y - 360) }
    setFlying(true)
    buzz(10)
    launch({
      from: start,
      to,
      color,
      onLand: () => {
        onLand(to)
        setFlying(false)
      },
    })
  }

  return (
    <motion.button
      ref={el}
      className={`orb ${flying ? 'gone' : ''}`}
      aria-label={label}
      title="Flick up or tap to fire"
      style={{ '--c': color, x, y, scale } as never}
      drag
      dragSnapToOrigin
      dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }}
      dragElastic={{ top: 0.9, bottom: 0.15, left: 0.15, right: 0.15 }}
      onPointerDown={(e) => {
        // Keep the row's own swipe from starting underneath the orb.
        e.stopPropagation()
        stop.current = chargeSound(500)
      }}
      onDragEnd={(_, info) => {
        if (info.offset.y < -FLICK_DISTANCE || info.velocity.y < -FLICK_SPEED) throwIt(info.point.y ? { x: info.point.x, y: info.point.y - window.scrollY } : undefined)
        else stop.current()
      }}
      onTap={() => throwIt()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          throwIt()
        }
      }}
      whileTap={{ scale: 0.9 }}
    >
      <motion.span className="orb-node" style={{ boxShadow: glow }} />
      <span className="orb-ring" />
      <motion.span className="orb-hint mono" style={{ opacity: lift }}>
        ↑
      </motion.span>
    </motion.button>
  )
}
