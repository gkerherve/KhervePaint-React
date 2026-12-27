// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './App.css'
import App from './App.tsx'
import { ErrorBoundary } from './ui/ErrorBoundary.tsx'
import { blankScene, confirmDiscard, openFile, startTitleService } from './app/file.ts'
import { getState, setState } from './app/store.ts'
import { resetHistory } from './app/doc.ts'
import * as doc from './app/doc.ts'
import { startLinked } from './app/linked.ts'
import { dropCopy, offerRecovery, startRecovery } from './app/recovery.ts'
import { runAction } from './app/actions.tsx'
import { isTauri, launchArgs, onOpenFiles, openedFiles, pageLog } from './platform/tauri.ts'
import { startMcpIfEnabled } from './mcp/service.ts'
import { scheduleUpdates } from './app/updates.tsx'
import { setLanguage, useLanguage } from './i18n/index.ts'
import { Splash, SPLASH_HASH, splashStep } from './ui/Splash.tsx'

// Errors go to the page log too: a desktop build has no console.
window.addEventListener('error', e => pageLog('error:', e.error ?? e.message))
window.addEventListener('unhandledrejection', e => pageLog('unhandled rejection:', e.reason))
for (const level of ['error', 'warn'] as const) {
  const orig = console[level].bind(console)
  console[level] = (...args: unknown[]) => { orig(...args); pageLog(`console.${level}:`, ...args) }
}

// The scripts that take the guide's pictures (scripts/guide) read the
// store; the shipped app never exposes it.
if (location.protocol === 'file:' || import.meta.env.DEV) Object.assign(window, { __kpaint: { getState, setState, runAction, doc } })

const splash = location.hash === SPLASH_HASH
// Another language draws the window afresh; the drawing is in the store.
function Window() { const lang = useLanguage(); return <ErrorBoundary key={lang}><App /></ErrorBoundary> }
if (splash) {
  // The start-up splash window (tauri.conf.json): the card on a clear page.
  for (const el of [document.documentElement, document.body]) el.style.background = 'transparent'
  document.body.style.margin = '0'
  document.body.style.overflow = 'hidden'
  void setLanguage(getState().settings.language).catch(() => {}).then(() => createRoot(document.getElementById('root')!).render(<Splash />))
} else {
  // The saved theme before the first paint, so nothing flashes light.
  document.documentElement.dataset.theme = getState().settings.theme
  createRoot(document.getElementById('root')!).render(<StrictMode><Window /></StrictMode>)
  {
    const scene = blankScene()
    const pt = scene.dpi / 72
    setState({ scene, style: { ...getState().style, pen: { color: '#ff1a1a1a', width: pt }, size: 9 * pt } })
  }
  resetHistory()
  startTitleService()
  startRecovery()
  startLinked()
  void splashStep('Building the window')
  void startMcpIfEnabled()
  scheduleUpdates()
  // The main window appears and the splash goes once the drawing or the
  // start page is there.
  void start().catch(e => { pageLog('start:', e); return false }).then(async offer => { await splashStep('Ready'); if (offer) await offerRecovery() })
}

// False when a drawing was opened: an older one is not offered over it.
async function start(): Promise<boolean> {
  // A drawing given to the app (a double-click in Finder / Explorer) opens;
  // else the start page, unless it was turned off: then a blank page.
  // The words of the chosen language, before the window shows.
  await setLanguage(getState().settings.language).catch(e => pageLog('language:', e))
  void splashStep('Opening the drawing')
  const drawing = (l: string[]) => l.find(a => /\.(svg|kpaint)$/i.test(a))
  const file = drawing([...await openedFiles(), ...await launchArgs()])
  void onOpenFiles(() => { void openedFiles().then(l => { const f = drawing(l); if (f) void openFile(f) }) })
  if (file && await openFile(file)) return false
  if (getState().settings.showStart) setState({ start: true, startBack: false })
  return true
}

// Closing with unsaved changes asks first (MainWindow.closeEvent).
if (splash) { /* the splash has nothing to save */ } else if (isTauri) {
  void import('@tauri-apps/api/window').then(({ getCurrentWindow }) => {
    const win = getCurrentWindow()
    void win.onCloseRequested(async e => {
      if (!(await confirmDiscard())) e.preventDefault()
      else await dropCopy()
    })
  })
} else {
  window.addEventListener('beforeunload', e => { if (document.title.endsWith('•')) e.preventDefault() })
}
