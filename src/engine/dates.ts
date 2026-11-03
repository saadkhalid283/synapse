const pad = (n: number) => String(n).padStart(2, '0')

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const parseKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const addDays = (k: string, n: number) => {
  const d = parseKey(k)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}

/** Whole days from a to b (b - a). */
export const diffDays = (a: string, b: string) =>
  Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / 86_400_000)

export const weekday = (k: string) => parseKey(k).toLocaleDateString(undefined, { weekday: 'short' })

export const prettyDate = (k: string) =>
  parseKey(k).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
