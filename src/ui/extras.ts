import type { Brain } from '../engine/brain'
import { dayKey, prettyDate } from '../engine/dates'
import type { Area, Habit, Logs } from '../engine/types'

/* ---------------- share poster ---------------- */

/** Composes a 1080×1350 poster from the live brain canvas and today's stats. */
export async function sharePoster(brain: Brain) {
  const src = document.querySelector<HTMLCanvasElement>('.scene canvas')
  if (!src) return
  const W = 1080
  const H = 1350
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  g.fillStyle = '#050608'
  g.fillRect(0, 0, W, H)
  // Cover-crop the brain into the top of the poster.
  const box = { x: 0, y: 140, w: W, h: 820 }
  const s = Math.max(box.w / src.width, box.h / src.height)
  const sw = box.w / s
  const sh = box.h / s
  g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, box.x, box.y, box.w, box.h)
  const fade = g.createLinearGradient(0, 860, 0, 960)
  fade.addColorStop(0, 'rgba(5,6,8,0)')
  fade.addColorStop(1, 'rgba(5,6,8,1)')
  g.fillStyle = fade
  g.fillRect(0, 860, W, 100)

  await document.fonts.ready
  g.fillStyle = '#e9ecf1'
  g.font = '500 30px "Space Grotesk"'
  g.fillText('S Y N A P S E', 64, 90)
  g.fillStyle = '#6f7787'
  g.font = '400 22px "JetBrains Mono"'
  g.textAlign = 'right'
  g.fillText(prettyDate(brain.today).toUpperCase(), W - 64, 90)
  g.textAlign = 'left'
  g.strokeStyle = 'rgba(255,255,255,0.12)'
  g.strokeRect(40.5, 40.5, W - 81, H - 81)

  const stats: [string, string][] = [
    ['NEURAL CHARGE', `${Math.round(brain.charge)}%`],
    ['INTEGRATION', `${Math.round(brain.integration)}%`],
    ['TOTAL XP', `${brain.totalXp}`],
  ]
  stats.forEach(([k, v], i) => {
    const x = 64 + i * 330
    g.fillStyle = '#6f7787'
    g.font = '400 18px "JetBrains Mono"'
    g.fillText(k, x, 1000)
    g.fillStyle = '#e9ecf1'
    g.font = '300 64px "Space Grotesk"'
    g.fillText(v, x, 1070)
  })
  const top = [...brain.areas].filter((a) => a.habits.length).sort((a, b) => b.charge - a.charge).slice(0, 4)
  top.forEach((a, i) => {
    const y = 1130 + i * 42
    g.fillStyle = a.area.color
    g.fillRect(64, y - 14, 4, 18)
    g.fillStyle = '#b4bac6'
    g.font = '400 20px "Space Grotesk"'
    g.fillText(`${a.area.name.toUpperCase()}  ·  LV ${a.level}`, 84, y)
    g.fillStyle = '#2a2f39'
    g.fillRect(500, y - 6, 516, 2)
    g.fillStyle = a.area.color
    g.fillRect(500, y - 6, (516 * a.charge) / 100, 2)
  })

  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
  if (!blob) return
  const file = new File([blob], `synapse-${dayKey()}.png`, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My SYNAPSE brain' })
      return
    } catch {
      /* fall through to download */
    }
  }
  download(file)
}

const download = (file: File) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

/* ---------------- backup ---------------- */

export function exportBackup(data: { areas: Area[]; habits: Habit[]; logs: Logs }) {
  const json = JSON.stringify({ app: 'synapse', version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2)
  download(new File([json], `synapse-backup-${dayKey()}.json`, { type: 'application/json' }))
}

export function pickBackup(): Promise<{ areas: Area[]; habits: Habit[]; logs: Logs } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/json,.json'
    input.onchange = async () => {
      const f = input.files?.[0]
      if (!f) return resolve(null)
      try {
        const d = JSON.parse(await f.text())
        if (d.app !== 'synapse' || !Array.isArray(d.areas) || !Array.isArray(d.habits) || typeof d.logs !== 'object') {
          return resolve(null)
        }
        resolve({ areas: d.areas, habits: d.habits, logs: d.logs })
      } catch {
        resolve(null)
      }
    }
    input.click()
  })
}

/* ---------------- ambient sound ---------------- */

let amb: { ctx: AudioContext; filter: BiquadFilterNode; gain: GainNode; stop: () => void } | null = null

/** A low generative drone; brighter and fuller as Neural Charge rises. */
export function ambient(on: boolean, charge: number) {
  if (!on) {
    amb?.stop()
    amb = null
    return
  }
  if (!amb) {
    try {
      const ctx = new AudioContext()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      filter.type = 'lowpass'
      gain.gain.value = 0
      filter.connect(gain).connect(ctx.destination)
      const oscs = [55, 82.41, 110.0, 164.81].map((f, i) => {
        const o = ctx.createOscillator()
        const og = ctx.createGain()
        o.type = i % 2 ? 'triangle' : 'sine'
        o.frequency.value = f
        o.detune.value = (i - 1.5) * 6
        og.gain.value = 0.22 / (i + 1)
        // Slow breathing on each voice.
        const lfo = ctx.createOscillator()
        const lg = ctx.createGain()
        lfo.frequency.value = 0.05 + i * 0.03
        lg.gain.value = 0.08 / (i + 1)
        lfo.connect(lg).connect(og.gain)
        o.connect(og).connect(filter)
        o.start()
        lfo.start()
        return [o, lfo]
      })
      gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 3)
      amb = {
        ctx,
        filter,
        gain,
        stop: () => {
          gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 1)
          setTimeout(() => {
            oscs.flat().forEach((o) => o.stop())
            void ctx.close()
          }, 1100)
        },
      }
    } catch {
      return
    }
  }
  if (amb.ctx.state === 'suspended') void amb.ctx.resume()
  amb.filter.frequency.linearRampToValueAtTime(250 + charge * 18, amb.ctx.currentTime + 2)
}

/* ---------------- smart reminders ---------------- */

export async function enableReminders(): Promise<boolean> {
  if (!('Notification' in window)) return false
  if (Notification.permission === 'granted') return true
  return (await Notification.requestPermission()) === 'granted'
}

/** Notifies once per habit per day, only when its pathway is about to fade. */
export function checkReminders(brain: Brain) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  if (new Date().getHours() < 9) return
  for (const s of Object.values(brain.habits)) {
    if (s.todayLog || (!s.atRisk && s.fadesIn > 1)) continue
    const key = `synapse-notified-${brain.today}-${s.habit.id}`
    try {
      if (localStorage.getItem(key)) continue
      localStorage.setItem(key, '1')
    } catch {
      continue
    }
    new Notification(s.atRisk ? `Never miss twice: ${s.habit.name}` : `${s.habit.name} fades tomorrow`, {
      body: `Even the micro version counts: ${s.habit.micro || 'the smallest step'}.`,
      icon: '/icon.svg',
      tag: s.habit.id,
    })
  }
}
