// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The frame of the app's own dialogs.
import { useEffect, useRef, type ReactNode } from 'react'
import { setState } from '../app/store.ts'
import './dialogs.css'

const close = () => setState({ dialog: null })

export function Frame({ title, children, buttons, wide = false, onEnter }: { title: string, children: ReactNode, buttons: ReactNode, wide?: boolean, onEnter?: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = box.current; if (el && !el.contains(document.activeElement)) (el.querySelector<HTMLElement>('[autofocus],input,select,button') ?? el).focus() }, [])
  return (
    <div className='dlg-backdrop dim' onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
      <div className={'dlg kdlg' + (wide ? ' wide' : '')} role='dialog' aria-modal='true' aria-label={title} ref={box} tabIndex={-1}
        onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') close(); else if (e.key === 'Enter' && onEnter && !(e.target instanceof HTMLTextAreaElement) && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); onEnter() } }}>
        <div className='dlg-title'>{title}</div>
        <div className='kdlg-body'>{children}</div>
        <div className='dlg-buttons'>{buttons}</div>
      </div>
    </div>
  )
}
