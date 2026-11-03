import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'

interface Burst {
  id: number
  x: number
  y: number
  color: string
  text: string
  big: boolean
}

let push: ((b: Omit<Burst, 'id'>) => void) | null = null
let nextId = 0

/** Fire a particle burst at a screen point. */
export const burst = (b: Omit<Burst, 'id'>) => push?.(b)

export function Bursts() {
  const [items, setItems] = useState<Burst[]>([])
  useEffect(() => {
    push = (b) => {
      const id = ++nextId
      setItems((xs) => [...xs, { ...b, id }])
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 1600)
    }
    return () => {
      push = null
    }
  }, [])

  return (
    <div className="bursts">
      <AnimatePresence>
        {items.map((b) => (
          <div key={b.id} className="burst" style={{ left: b.x, top: b.y }}>
            {Array.from({ length: b.big ? 26 : 16 }, (_, i) => {
              const a = (i / (b.big ? 26 : 16)) * Math.PI * 2 + Math.random() * 0.4
              const d = (b.big ? 90 : 60) + Math.random() * 50
              return (
                <motion.i
                  key={i}
                  style={{ background: b.color, boxShadow: `0 0 10px ${b.color}` }}
                  initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                  animate={{ x: Math.cos(a) * d, y: Math.sin(a) * d, scale: 0, opacity: 0 }}
                  transition={{ duration: 0.8 + Math.random() * 0.4, ease: [0.16, 1, 0.3, 1] }}
                />
              )
            })}
            <motion.span
              className="burst-ring"
              style={{ borderColor: b.color }}
              initial={{ scale: 0.2, opacity: 1 }}
              animate={{ scale: b.big ? 4 : 3, opacity: 0 }}
              transition={{ duration: 0.7, ease: 'easeOut' }}
            />
            <motion.b
              className="burst-text"
              style={{ color: b.color }}
              initial={{ y: 0, opacity: 0, scale: 0.6 }}
              animate={{ y: -70, opacity: [0, 1, 1, 0], scale: 1 }}
              transition={{ duration: 1.5, ease: 'easeOut' }}
            >
              {b.text}
            </motion.b>
          </div>
        ))}
      </AnimatePresence>
    </div>
  )
}
