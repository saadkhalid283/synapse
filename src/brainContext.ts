import { createContext, useContext } from 'react'
import type { Brain } from './engine/brain'

export const BrainContext = createContext<Brain | null>(null)

export const useBrainCtx = () => {
  const b = useContext(BrainContext)
  if (!b) throw new Error('BrainContext missing')
  return b
}
