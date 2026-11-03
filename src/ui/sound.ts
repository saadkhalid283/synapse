import { useStore } from '../store'

let ctx: AudioContext | null = null
const ac = () => {
  if (!useStore.getState().sound) return null
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

// A minor pentatonic so every region's chime harmonises with the others.
const SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33]

/** Rising charge while a habit is held. Returns a stop function. */
export function chargeSound(ms: number) {
  const c = ac()
  if (!c) return () => {}
  const t = c.currentTime
  const osc = c.createOscillator()
  const filt = c.createBiquadFilter()
  const g = c.createGain()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(90, t)
  osc.frequency.exponentialRampToValueAtTime(420, t + ms / 1000)
  filt.type = 'lowpass'
  filt.frequency.setValueAtTime(300, t)
  filt.frequency.exponentialRampToValueAtTime(2600, t + ms / 1000)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.06, t + ms / 1000)
  osc.connect(filt).connect(g).connect(c.destination)
  osc.start()
  return () => {
    const n = c.currentTime
    g.gain.cancelScheduledValues(n)
    g.gain.setValueAtTime(g.gain.value, n)
    g.gain.exponentialRampToValueAtTime(0.0001, n + 0.08)
    osc.stop(n + 0.1)
  }
}

export function fireSound(areaIndex: number, micro: boolean, spark: boolean) {
  const c = ac()
  if (!c) return
  const t = c.currentTime
  const root = SCALE[areaIndex % SCALE.length] * (micro ? 1 : 2)
  const notes = spark ? [1, 1.25, 1.5, 2, 2.5] : micro ? [1, 1.5] : [1, 1.5, 2]
  notes.forEach((r, i) => {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = i % 2 ? 'triangle' : 'sine'
    o.frequency.value = root * r
    const s = t + i * 0.06
    g.gain.setValueAtTime(0.0001, s)
    g.gain.exponentialRampToValueAtTime(0.09 / (i + 1) + 0.03, s + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, s + 1.4)
    o.connect(g).connect(c.destination)
    o.start(s)
    o.stop(s + 1.5)
  })
  // Sub thump when the pulse lands in the core.
  const sub = c.createOscillator()
  const sg = c.createGain()
  sub.frequency.setValueAtTime(120, t + 1.15)
  sub.frequency.exponentialRampToValueAtTime(40, t + 1.5)
  sg.gain.setValueAtTime(0.0001, t)
  sg.gain.setValueAtTime(0.0001, t + 1.14)
  sg.gain.exponentialRampToValueAtTime(0.18, t + 1.16)
  sg.gain.exponentialRampToValueAtTime(0.0001, t + 1.6)
  sub.connect(sg).connect(c.destination)
  sub.start(t)
  sub.stop(t + 1.7)
  // Whoosh of the signal travelling.
  const len = c.sampleRate * 1.2
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const src = c.createBufferSource()
  const bp = c.createBiquadFilter()
  const ng = c.createGain()
  src.buffer = buf
  bp.type = 'bandpass'
  bp.Q.value = 6
  bp.frequency.setValueAtTime(3000, t)
  bp.frequency.exponentialRampToValueAtTime(300, t + 1.2)
  ng.gain.setValueAtTime(0.05, t)
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.2)
  src.connect(bp).connect(ng).connect(c.destination)
  src.start(t)
}

export function tickSound() {
  const c = ac()
  if (!c) return
  const o = c.createOscillator()
  const g = c.createGain()
  o.frequency.value = 1400
  g.gain.setValueAtTime(0.03, c.currentTime)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.05)
  o.connect(g).connect(c.destination)
  o.start()
  o.stop(c.currentTime + 0.06)
}

export const buzz = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    /* unsupported */
  }
}
