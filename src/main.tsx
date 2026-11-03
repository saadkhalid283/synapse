import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { startSync } from './sync'

startSync()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'))
}

// No StrictMode: its double mount leaves drei <Html> labels with an empty root.
createRoot(document.getElementById('root')!).render(<App />)
