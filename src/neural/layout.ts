import * as THREE from 'three'
import type { Area, Habit } from '../engine/types'

export const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const randomUnit = (r: () => number) => {
  const u = r() * 2 - 1
  const a = r() * Math.PI * 2
  const s = Math.sqrt(1 - u * u)
  return new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a))
}

/** Brain-shaped ellipsoid squash. */
const SQUASH = new THREE.Vector3(0.78, 0.66, 1.08)

export interface NeuronLayout {
  pos: THREE.Vector3
  path: THREE.CatmullRomCurve3
}

export interface Layout {
  hubs: Record<string, THREE.Vector3>
  neurons: Record<string, NeuronLayout>
}

export function buildLayout(areas: Area[], habits: Habit[]): Layout {
  const hubs: Record<string, THREE.Vector3> = {}
  const n = Math.max(areas.length, 1)
  const golden = Math.PI * (3 - Math.sqrt(5))
  areas.forEach((a, i) => {
    const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    const th = golden * i + 0.6
    hubs[a.id] = new THREE.Vector3(Math.cos(th) * r, y * 0.85, Math.sin(th) * r).multiplyScalar(5).multiply(SQUASH).add(new THREE.Vector3(0, 0.9, 0))
  })

  const neurons: Record<string, NeuronLayout> = {}
  for (const h of habits) {
    const hub = hubs[h.areaId]
    if (!hub) continue
    const r = seeded(hash(h.id))
    const out = hub.clone().normalize()
    const dir = randomUnit(r).multiplyScalar(0.9).add(out.multiplyScalar(0.75)).normalize()
    const pos = hub.clone().add(dir.multiplyScalar(1.1 + r() * 0.8))
    const j = () => randomUnit(r).multiplyScalar(0.35)
    const path = new THREE.CatmullRomCurve3([
      pos,
      pos.clone().lerp(hub, 0.5).add(j()),
      hub.clone(),
      hub.clone().multiplyScalar(0.55).add(j()),
      hub.clone().normalize().multiplyScalar(1.05),
    ])
    neurons[h.id] = { pos, path }
  }
  return { hubs, neurons }
}

export function bridgeCurve(a: THREE.Vector3, b: THREE.Vector3) {
  const mid = a.clone().add(b).multiplyScalar(0.32)
  mid.y += 0.6
  return new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone())
}

/** Branching fibres around a point; returns flat segment pairs. */
export function dendrites(origin: THREE.Vector3, seed: number, branches: number, reach: number, depth = 3) {
  const r = seeded(seed)
  const pts: number[] = []
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, depth: number) => {
    const to = from.clone().add(dir.clone().multiplyScalar(len))
    pts.push(from.x, from.y, from.z, to.x, to.y, to.z)
    if (depth <= 0) return
    const kids = 1 + Math.floor(r() * 2)
    for (let k = 0; k < kids; k++) {
      const nd = dir.clone().add(randomUnit(r).multiplyScalar(0.55)).normalize()
      grow(to, nd, len * (0.55 + r() * 0.2), depth - 1)
    }
  }
  for (let b = 0; b < branches; b++) grow(origin, randomUnit(r), reach * (0.4 + r() * 0.4), depth)
  return new Float32Array(pts)
}
