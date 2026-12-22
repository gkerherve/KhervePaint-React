// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The app's modal dialogs (QInputDialog, QMessageBox), as promises:
// askText, askChoice and showInfo. A WebView has no window.prompt to rely
// on, so they are drawn here.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'

interface Request {
  title: string
  message?: ReactNode
  input?: { label: string, value: string, placeholder?: string }
  buttons: string[]
  // The button Enter presses; Escape picks the last (Cancel / Close).
  primary: number
  resolve: (r: { button: number, text: string }) => void
}

let current: Request | null = null
const listeners = new Set<() => void>()
const set = (r: Request | null) => { current = r; for (const l of listeners) l() }

function ask(r: Omit<Request, 'resolve'>): Promise<{ button: number, text: string }> {
  return new Promise(resolve => set({ ...r, resolve }))
}

export async function askText(title: string, label: string, value = '', placeholder = ''): Promise<string | null> {
  const r = await ask({ title, input: { label, value, placeholder }, buttons: ['OK', 'Cancel'], primary: 0 })
  return r.button === 0 ? r.text : null
}

// The index of the button pressed (the last one on Escape).
export async function askChoice(title: string, message: ReactNode, buttons: string[], primary = 0): Promise<number> {
  return (await ask({ title, message, buttons, primary })).button
}

export async function showInfo(title: string, message: ReactNode): Promise<void> {
  await ask({ title, message, buttons: ['Close'], primary: 0 })
}

export function DialogHost() {
  const req = useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => current)
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!req) return
    setText(req.input?.value ?? '')
    requestAnimationFrame(() => { input.current?.focus(); input.current?.select() })
  }, [req])
  if (!req) return null
  const done = (button: number) => { set(null); req.resolve({ button, text }) }
  return (
    <div className='dlg-backdrop' onMouseDown={e => { if (e.target === e.currentTarget) done(req.buttons.length - 1) }}>
      <div className='dlg' role='dialog' aria-label={req.title}
        onKeyDown={e => {
          if (e.key === 'Escape') { e.preventDefault(); done(req.buttons.length - 1) }
          else if (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); done(req.primary) }
        }}>
        <div className='dlg-title'>{req.title}</div>
        {req.message && <div className='dlg-message'>{req.message}</div>}
        {req.input && (
          <label className='dlg-field'>
            <span>{req.input.label}</span>
            <input ref={input} value={text} placeholder={req.input.placeholder} onChange={e => setText(e.target.value)} />
          </label>
        )}
        <div className='dlg-buttons'>
          {req.buttons.map((b, i) => (
            <button type='button' key={b} className={i === req.primary ? 'primary' : ''} autoFocus={!req.input && i === req.primary}
              onClick={() => done(i)}>{b}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
