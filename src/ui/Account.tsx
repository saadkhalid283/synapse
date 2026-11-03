import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useStore } from '../store'
import { signIn, signOut, supabase, syncNow, useSync, type SyncStatus } from '../sync'

const LABEL: Record<SyncStatus, string> = {
  local: 'LOCAL ONLY',
  syncing: 'SYNCING',
  synced: 'SYNCED',
  offline: 'OFFLINE',
  error: 'SYNC ERROR',
}

export function SyncPill() {
  const status = useSync((s) => s.status)
  const setOverlay = useStore((s) => s.setOverlay)
  return (
    <button className={`sync-pill ${status}`} onClick={() => setOverlay('account')} title="Account and sync">
      <i />
      {LABEL[status]}
    </button>
  )
}

const ago = (t: number | null) => {
  if (!t) return 'never'
  const s = Math.round((Date.now() - t) / 1000)
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`
}

export function Account() {
  const overlay = useStore((s) => s.overlay)
  const setOverlay = useStore((s) => s.setOverlay)
  const { email, status, lastSynced, error } = useSync()
  const [input, setInput] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  const send = async () => {
    if (!/^\S+@\S+\.\S+$/.test(input)) return setMsg('Enter a valid email address.')
    setBusy(true)
    const err = await signIn(input.trim())
    setBusy(false)
    if (err) setMsg(err)
    else setSent(true)
  }

  return (
    <AnimatePresence>
      {overlay === 'account' && (
        <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOverlay(null)}>
          <motion.section
            className="panel sheet"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ ease: [0.16, 1, 0.3, 1], duration: 0.5 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button className="close" onClick={() => setOverlay(null)} aria-label="Close">
              ✕
            </button>
            <p className="eyebrow">ACCOUNT · CLOUD SYNC</p>
            {!supabase ? (
              <h2 className="sheet-title">Sync is not configured</h2>
            ) : email ? (
              <>
                <h2 className="sheet-title">Your brain is backed up</h2>
                <div className="acct-grid">
                  <div>
                    <span>Signed in as</span>
                    <b>{email}</b>
                  </div>
                  <div>
                    <span>Status</span>
                    <b className={`acct-status ${status}`}>{LABEL[status]}</b>
                  </div>
                  <div>
                    <span>Last synced</span>
                    <b>{ago(lastSynced)}</b>
                  </div>
                </div>
                {error && <p className="acct-err mono">{error}</p>}
                <p className="dim sheet-sub acct-note">
                  Every fire is saved on this device first and uploaded a moment later. Offline changes upload as soon as you reconnect.
                </p>
                <div className="editor-actions">
                  <button className="ghost danger" onClick={() => void signOut()}>
                    Sign out
                  </button>
                  <span className="spacer" />
                  <button className="primary" onClick={() => void syncNow()} disabled={status === 'syncing'}>
                    Sync now
                  </button>
                </div>
              </>
            ) : sent ? (
              <>
                <h2 className="sheet-title">Check your inbox</h2>
                <p className="acct-note">
                  We sent a sign-in link to <b>{input}</b>. Open it on this device and you'll land back here, signed in. Your current brain merges into your account automatically.
                </p>
                <div className="editor-actions">
                  <button className="ghost" onClick={() => setSent(false)}>
                    Use another email
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="sheet-title">Save your brain to the cloud</h2>
                <p className="dim sheet-sub">No password. We email you a one-tap sign-in link, then your habits sync across every device.</p>
                <form
                  className="field"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void send()
                  }}
                >
                  <span>Email</span>
                  <input type="email" autoFocus value={input} onChange={(e) => (setInput(e.target.value), setMsg(null))} placeholder="you@example.com" />
                  {msg && <p className="acct-err mono">{msg}</p>}
                  <div className="editor-actions">
                    <span className="spacer" />
                    <button className="primary" type="submit" disabled={busy}>
                      {busy ? 'Sending…' : 'Email me a link'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
