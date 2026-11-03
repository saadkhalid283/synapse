import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { deleteCloud, useSync } from '../sync'

const KEY = 'synapse-install-dismissed'
const standalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

interface InstallEvent extends Event {
  prompt: () => Promise<void>
}

/** Nudges phone users to install SYNAPSE to the home screen, once. */
export function InstallHint() {
  const onboarded = useStore((s) => s.onboarded)
  const [show, setShow] = useState(false)
  const [prompt, setPrompt] = useState<InstallEvent | null>(null)

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setPrompt(e as InstallEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  useEffect(() => {
    let dismissed = false
    try {
      dismissed = !!localStorage.getItem(KEY)
    } catch {
      /* ignore */
    }
    if (!onboarded || dismissed || standalone() || !window.matchMedia('(max-width: 760px)').matches) return
    const t = setTimeout(() => setShow(true), 8000)
    return () => clearTimeout(t)
  }, [onboarded])

  const close = () => {
    setShow(false)
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* ignore */
    }
  }

  return (
    <AnimatePresence>
      {show && (isIOS() || prompt) && (
        <motion.div className="install panel" initial={{ y: -80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -80, opacity: 0 }}>
          <div>
            <b>Install SYNAPSE</b>
            {isIOS() ? (
              <span>
                Tap <em>Share</em> ⎋ then <em>Add to Home Screen</em>. It opens full screen like a native app.
              </span>
            ) : (
              <span>Add it to your home screen for one-tap, full-screen access.</span>
            )}
          </div>
          {prompt && (
            <button
              className="primary"
              onClick={async () => {
                await prompt.prompt()
                close()
              }}
            >
              Install
            </button>
          )}
          <button className="alert-x" onClick={close} aria-label="Dismiss">
            ✕
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function About() {
  const overlay = useStore((s) => s.overlay)
  const setOverlay = useStore((s) => s.setOverlay)
  const email = useSync((s) => s.email)
  const [confirm, setConfirm] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  return (
    <AnimatePresence>
      {overlay === 'about' && (
        <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOverlay(null)}>
          <motion.section className="panel sheet" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
            <button className="close" onClick={() => setOverlay(null)} aria-label="Close">
              ✕
            </button>
            <p className="eyebrow">ABOUT · PRIVACY</p>
            <h2 className="sheet-title">SYNAPSE</h2>
            <div className="about">
              <p>
                A habit engine shaped like a brain. Each habit is a neuron; every time you do it, its pathway strengthens. Miss it and the pathway fades, but one miss never wipes your progress.
              </p>
              <h4>How momentum works</h4>
              <p>
                Each day carries 88% of yesterday's momentum forward and adds today's effort. A micro-fire counts as half. After roughly 66 strong days a pathway turns gold: hardwired.
              </p>
              <h4>Your data</h4>
              <p>
                Everything is stored on this device first. If you sign in, a copy is kept in your private cloud row that only your account can read. There are no ads, no tracking and no third-party analytics.
              </p>
            </div>
            {email && (
              <div className="editor-actions">
                <button
                  className="danger"
                  onClick={async () => {
                    if (!confirm) return setConfirm(true)
                    const err = await deleteCloud()
                    setMsg(err ?? 'Cloud copy deleted. This device still has your data.')
                    setConfirm(false)
                  }}
                >
                  {confirm ? 'Tap again to delete your cloud copy' : 'Delete my cloud data'}
                </button>
              </div>
            )}
            {msg && <p className="acct-err mono">{msg}</p>}
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
