import { motion } from 'motion/react'
import { useEffect, useState } from 'react'

interface Flight {
  id: number
  from: { x: number; y: number }
  to: { x: number; y: number }
  color: string
  onLand: () => void
}

let push: ((f: Omit<Flight, 'id'>) => void) | null = null
let nextId = 0

/** Send a spark of light across the screen; `onLand` runs on impact. */
export const launch = (f: Omit<Flight, 'id'>) => (push ? push(f) : f.onLand())

const DURATION = 0.62
const TRAIL = 6

/** Points along a curve that arcs out to the side before diving into the target. */
function arc(from: Flight['from'], to: Flight['to']) {
  const bend = (to.x > from.x ? -1 : 1) * Math.min(120, Math.abs(to.y - from.y) * 0.35)
  const c = { x: (from.x + to.x) / 2 + bend, y: Math.min(from.y, to.y) + (from.y - to.y) * 0.15 }
  const xs: number[] = []
  const ys: number[] = []
  for (let i = 0; i <= 14; i++) {
    const t = i / 14
    const u = 1 - t
    xs.push(u * u * from.x + 2 * u * t * c.x + t * t * to.x)
    ys.push(u * u * from.y + 2 * u * t * c.y + t * t * to.y)
  }
  return { xs, ys }
}

function Spark({ f, done }: { f: Flight; done: () => void }) {
  const { xs, ys } = arc(f.from, f.to)
  const ease = [0.55, 0, 0.85, 0.35] as const
  return (
    <>
      {Array.from({ length: TRAIL }, (_, i) => (
        <motion.i
          key={i}
          className="flight-trail"
          style={{ background: f.color }}
          initial={{ x: f.from.x, y: f.from.y, opacity: 0 }}
          animate={{ x: xs, y: ys, opacity: [0, 0.7 - i * 0.1, 0], scale: 1 - i * 0.12 }}
          transition={{ duration: DURATION, delay: i * 0.035, ease }}
        />
      ))}
      <motion.i
        className="flight-core"
        style={{ background: f.color, boxShadow: `0 0 18px ${f.color}` }}
        initial={{ x: f.from.x, y: f.from.y, scale: 1.4, rotate: 45 }}
        animate={{ x: xs, y: ys, scale: [1.4, 1, 0.5], rotate: 405 }}
        transition={{ duration: DURATION, ease }}
        onAnimationComplete={() => {
          f.onLand()
          done()
        }}
      />
    </>
  )
}

export function Flights() {
  const [items, setItems] = useState<Flight[]>([])
  useEffect(() => {
    push = (f) => setItems((xs) => [...xs, { ...f, id: ++nextId }])
    return () => {
      push = null
    }
  }, [])
  return (
    <div className="flights">
      {items.map((f) => (
        <Spark key={f.id} f={f} done={() => setItems((xs) => xs.filter((x) => x.id !== f.id))} />
      ))}
    </div>
  )
}
