import { seeded } from './layout'

/* 3D simplex noise (after Stefan Gustavson), returns roughly -1..1. */
const GRAD = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1]
const perm = new Uint8Array(512)
{
  const r = seeded(2024)
  const p = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]
}
const F3 = 1 / 3
const G3 = 1 / 6

function corner(gi: number, x: number, y: number, z: number) {
  let t = 0.6 - x * x - y * y - z * z
  if (t < 0) return 0
  t *= t
  const g = (gi % 12) * 3
  return t * t * (GRAD[g] * x + GRAD[g + 1] * y + GRAD[g + 2] * z)
}

export function noise3(xin: number, yin: number, zin: number) {
  const s = (xin + yin + zin) * F3
  const i = Math.floor(xin + s)
  const j = Math.floor(yin + s)
  const k = Math.floor(zin + s)
  const t = (i + j + k) * G3
  const x0 = xin - (i - t)
  const y0 = yin - (j - t)
  const z0 = zin - (k - t)
  let i1, j1, k1, i2, j2, k2
  if (x0 >= y0) {
    if (y0 >= z0) [i1, j1, k1, i2, j2, k2] = [1, 0, 0, 1, 1, 0]
    else if (x0 >= z0) [i1, j1, k1, i2, j2, k2] = [1, 0, 0, 1, 0, 1]
    else [i1, j1, k1, i2, j2, k2] = [0, 0, 1, 1, 0, 1]
  } else if (y0 < z0) [i1, j1, k1, i2, j2, k2] = [0, 0, 1, 0, 1, 1]
  else if (x0 < z0) [i1, j1, k1, i2, j2, k2] = [0, 1, 0, 0, 1, 1]
  else [i1, j1, k1, i2, j2, k2] = [0, 1, 0, 1, 1, 0]
  const ii = i & 255
  const jj = j & 255
  const kk = k & 255
  const n0 = corner(perm[ii + perm[jj + perm[kk]]], x0, y0, z0)
  const n1 = corner(perm[ii + i1 + perm[jj + j1 + perm[kk + k1]]], x0 - i1 + G3, y0 - j1 + G3, z0 - k1 + G3)
  const n2 = corner(perm[ii + i2 + perm[jj + j2 + perm[kk + k2]]], x0 - i2 + 2 * G3, y0 - j2 + 2 * G3, z0 - k2 + 2 * G3)
  const n3 = corner(perm[ii + 1 + perm[jj + 1 + perm[kk + 1]]], x0 - 1 + 3 * G3, y0 - 1 + 3 * G3, z0 - 1 + 3 * G3)
  return 32 * (n0 + n1 + n2 + n3)
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
/** GLSL-style smoothstep; edges may be reversed. */
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

/** Zero-crossings of 3D noise trace the meandering grooves between gyri (1 = deep in a sulcus). */
function sulci(x: number, y: number, z: number) {
  const a = 1 - Math.abs(noise3(x, y, z))
  const b = 1 - Math.abs(noise3(x * 2.13 + 11.7, y * 2.13 + 11.7, z * 2.13 + 11.7))
  return Math.max(a ** 11, b ** 14 * 0.6)
}

export type Part = 'left' | 'right' | 'cerebellum' | 'stem'

/**
 * Maps a point on the unit sphere (or, for the stem, a cylinder vertex) to the brain surface.
 * Writes the sculpted position into `out` and returns the groove depth (1 = sulcus, 0 = crest).
 */
export function brainShape(nx: number, ny: number, nz: number, part: Part, out: Float32Array, o: number) {
  if (part === 'stem') {
    out[o] = nx
    out[o + 1] = ny
    out[o + 2] = nz
    return (1 - Math.abs(Math.sin(Math.atan2(nx, nz) * 7 + ny * 0.6))) ** 8 * 0.6
  }
  if (part === 'cerebellum') {
    const rx = 2.75
    const ry = 1.35
    const rz = 1.85
    const f = Math.sin(ny * 36 + noise3(nx * 2.4, ny * 2.4, nz * 2.4) * 2.2)
    const groove = (1 - Math.abs(f)) ** 6
    let qx = nx * rx
    const qy = ny * ry
    let qz = nz * rz
    if (qz > 0.5) qz = 0.5 + (qz - 0.5) * 0.35
    if (Math.abs(qx) < 0.5) qz -= 0.25 * (1 - Math.abs(qx) / 0.5)
    const l = Math.hypot(nx / rx, ny / ry, nz / rz)
    const d = -groove * 0.1
    qx += (nx / rx / l) * d
    out[o] = qx
    out[o + 1] = qy + ((ny / ry / l) * d) - 2.0
    out[o + 2] = qz + ((nz / rz / l) * d) - 5.35
    return groove
  }
  const side = part === 'left' ? -1 : 1
  let px = nx
  const py = ny
  const pz = nz
  if (px * side < 0) px *= 0.12
  const rx = 3.85 * (1 + (0.84 - 1) * smooth(0.2, 1.0, pz))
  const ry = 4.4 * (1 + (0.8 - 1) * smooth(0.1, -1.0, pz))
  const rz = 7.4
  let qx = px * rx
  let qy = py * ry
  const qz = pz * rz
  if (qy < -1.4) qy = -1.4 + (qy + 1.4) * 0.3
  const lateral = smooth(0.15, 0.85, px * side)
  const temporal = lateral * smooth(-0.75, -0.05, pz) * smooth(0.7, 0.15, pz) * smooth(0.05, -0.55, py)
  qy -= temporal * 1.6
  qx += side * temporal * 0.25
  const syl = lateral * Math.exp(-(((py + 0.1 - pz * 0.4) * 10) ** 2)) * smooth(0.7, -0.3, pz)
  const cen = smooth(-0.1, 0.7, py) * Math.exp(-(((pz - 0.02 + py * 0.32 + 0.05 * Math.sin(px * 14)) * 15) ** 2))
  const s = sulci(nx * 3.4 + side * 5.3, ny * 3.4 + side * 5.3, nz * 3.4 + side * 5.3)
  const groove = clamp01(Math.max(s, syl, cen * 0.9))
  const ex = px / rx
  const ey = py / ry
  const ez = pz / rz
  const l = Math.hypot(ex, ey, ez)
  const d = 0.06 - s * 0.34 - syl * 0.5 - cen * 0.18
  out[o] = qx + (ex / l) * d + side * 0.62
  out[o + 1] = qy + (ey / l) * d + 0.35
  out[o + 2] = qz + (ez / l) * d
  return groove
}
