import { createClient, type Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import type { Area, Habit, Logs } from './engine/types'
import { useStore } from './store'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase = url && key ? createClient(url, key) : null

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error'

interface SyncState {
  email: string | null
  status: SyncStatus
  lastSynced: number | null
  error: string | null
}

export const useSync = create<SyncState>()(() => ({ email: null, status: 'local', lastSynced: null, error: null }))

interface Payload {
  areas: Area[]
  habits: Habit[]
  logs: Logs
}

const META = 'synapse-sync-meta'
/** Remote updated_at we last saw, and whether local has changes not yet uploaded. */
const readMeta = (): { remoteAt: string | null; dirty: boolean; userId: string | null } => {
  try {
    return { remoteAt: null, dirty: false, userId: null, ...JSON.parse(localStorage.getItem(META) ?? '{}') }
  } catch {
    return { remoteAt: null, dirty: false, userId: null }
  }
}
const writeMeta = (m: Partial<ReturnType<typeof readMeta>>) => {
  try {
    localStorage.setItem(META, JSON.stringify({ ...readMeta(), ...m }))
  } catch {
    /* storage unavailable */
  }
}

const local = (): Payload => {
  const { areas, habits, logs } = useStore.getState()
  return { areas, habits, logs }
}

const byId = <T extends { id: string }>(a: T[], b: T[]) => {
  const m = new Map(a.map((x) => [x.id, x]))
  for (const x of b) m.set(x.id, x)
  return [...m.values()]
}

/** Union of both sides; on an id clash the second argument wins. */
const merge = (base: Payload, winner: Payload): Payload => ({
  areas: byId(base.areas, winner.areas),
  habits: byId(base.habits, winner.habits),
  logs: { ...base.logs, ...winner.logs },
})

let session: Session | null = null
let applying = false

const apply = (p: Payload) => {
  applying = true
  useStore.setState({ areas: p.areas, habits: p.habits, logs: p.logs, onboarded: p.areas.length > 0 || useStore.getState().onboarded })
  applying = false
}

async function push() {
  if (!supabase || !session) return
  if (!navigator.onLine) return useSync.setState({ status: 'offline' })
  useSync.setState({ status: 'syncing' })
  const { data, error } = await supabase
    .from('brains')
    .upsert({ user_id: session.user.id, data: local(), updated_at: new Date().toISOString() })
    .select('updated_at')
    .single()
  if (error) return useSync.setState({ status: 'error', error: error.message })
  writeMeta({ remoteAt: data.updated_at, dirty: false })
  useSync.setState({ status: 'synced', lastSynced: Date.now(), error: null })
}

/** Pull the cloud copy. On first sign-in (or with unsent local edits) the two sides are merged. */
export async function pull() {
  if (!supabase || !session) return
  if (!navigator.onLine) return useSync.setState({ status: 'offline' })
  useSync.setState({ status: 'syncing' })
  const { data, error } = await supabase.from('brains').select('data, updated_at').eq('user_id', session.user.id).maybeSingle()
  if (error) return useSync.setState({ status: 'error', error: error.message })
  const meta = readMeta()
  const firstTime = meta.userId !== session.user.id
  if (!data) {
    // Nothing in the cloud yet: this device's brain becomes the account's brain.
    writeMeta({ userId: session.user.id })
    return push()
  }
  const remote = data.data as Payload
  if (firstTime || meta.dirty) {
    apply(merge(remote, local()))
    writeMeta({ userId: session.user.id })
    return push()
  }
  if (data.updated_at !== meta.remoteAt) apply(remote)
  writeMeta({ remoteAt: data.updated_at })
  useSync.setState({ status: 'synced', lastSynced: Date.now(), error: null })
}

export const syncNow = () => pull()

export async function signIn(email: string) {
  if (!supabase) return 'Sync is not configured.'
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } })
  return error?.message ?? null
}

/** Removes this account's cloud row and signs out; local data stays. */
export async function deleteCloud() {
  if (!supabase || !session) return 'Not signed in.'
  const { error } = await supabase.from('brains').delete().eq('user_id', session.user.id)
  if (error) return error.message
  await signOut()
  return null
}

export async function signOut() {
  await supabase?.auth.signOut()
  writeMeta({ userId: null, remoteAt: null, dirty: false })
}

let timer: ReturnType<typeof setTimeout> | undefined

/** Wire auth, change-tracking and reconnect handling. Call once at startup. */
export function startSync() {
  if (!supabase) return
  supabase.auth.onAuthStateChange((_event, s) => {
    const was = session?.user.id
    session = s
    useSync.setState({ email: s?.user.email ?? null, status: s ? useSync.getState().status : 'local' })
    if (s && s.user.id !== was) void pull()
  })

  useStore.subscribe((s, prev) => {
    if (applying || (s.areas === prev.areas && s.habits === prev.habits && s.logs === prev.logs)) return
    writeMeta({ dirty: true })
    if (!session) return
    clearTimeout(timer)
    timer = setTimeout(() => void push(), 1500)
  })

  window.addEventListener('online', () => void (readMeta().dirty ? pull() : push()))
  window.addEventListener('offline', () => session && useSync.setState({ status: 'offline' }))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void pull()
  })
}
