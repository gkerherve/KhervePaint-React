// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The window's title bar, as Word's (and kTeX's, TitleBar.tsx there): the
// quick-access tools on the left (New, Save, Undo, Redo), the drawing's
// name and kPaint's version in the middle, the tool search and Help on the
// right. On macOS the system title bar is hidden (tauri.conf.json
// titleBarStyle "Overlay") and its three buttons sit over this bar's left
// end; on Windows kPaint turns the system's off (lib.rs) and this bar draws
// minimise / maximise / close itself. Any part of the bar that is not a
// control moves the window, and a double-click there zooms it.
import type { MouseEvent as BarMouse } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { runAction } from '../app/actions.tsx'
import { documentName } from '../app/file.ts'
import { useStore } from '../app/store.ts'
import { isTauri } from '../platform/tauri.ts'
import { SHORT_NAME, VERSION } from '../version.ts'
import { Icon } from './icons'
import { ToolSearch } from './Ribbon.tsx'
import { COMMANDS } from './ribbonModel.ts'
import { TOOL_GO_EVENT, type ToolHit } from './ribbonSearch'
import './titlebar.css'

export type TitleBarKind = 'mac' | 'windows' | null

// Which bar this window shows: the macOS overlay, Windows' own, or none
// (Linux and a plain browser keep the system's title bar; ?titlebar=mac or
// ?titlebar=windows tries one in a browser).
export function titleBarKind(): TitleBarKind {
  if (typeof window === 'undefined') return null
  const asked = new URLSearchParams(window.location.search).get('titlebar')
  if (asked === 'mac' || asked === 'windows') return asked
  if (!isTauri) return null
  const ua = navigator.platform || navigator.userAgent
  if (/Mac/i.test(ua)) return 'mac'
  if (/Win/i.test(ua)) return 'windows'
  return null
}

const CONTROLS = 'button, a, input, select, textarea, [role="listbox"], .rb-search'

function dragBar(e: BarMouse) {
  if (e.button !== 0 || !isTauri) return
  const target = e.target as Element
  if (target.closest(CONTROLS)) return
  // Windows: Tauri's own drag region handles the elements marked for it.
  if (target.hasAttribute('data-tauri-drag-region')) return
  e.preventDefault()
  if (e.detail === 2) void getCurrentWindow().toggleMaximize()
  else void invoke('start_window_drag').catch(() => getCurrentWindow().startDragging())
}

function BarButton({ id, icon, off = false }: { id: string, icon: string, off?: boolean }) {
  const c = COMMANDS[id]
  const label = (c?.ribbon ?? c?.text ?? id).replace(/&/g, '')
  const tip = c?.shortcut ? `${label} (${c.shortcut.replace(/Ctrl/g, /Mac/i.test(navigator.platform) ? '⌘' : 'Ctrl')})` : label
  return (
    <button type='button' className='tb-btn' aria-label={label} title={tip} disabled={off} onClick={() => { void runAction(id) }}>
      <Icon name={icon} size={18} />
    </button>
  )
}

function WindowButtons() {
  const w = () => getCurrentWindow()
  return (
    <div className='tb-win'>
      <button type='button' aria-label='Minimise' title='Minimise' onClick={() => { void w().minimize() }}>
        <svg width='10' height='10' viewBox='0 0 10 10'><path d='M0 5.5h10' stroke='currentColor' /></svg>
      </button>
      <button type='button' aria-label='Maximise' title='Maximise' onClick={() => { void w().toggleMaximize() }}>
        <svg width='10' height='10' viewBox='0 0 10 10'><rect x='.5' y='.5' width='9' height='9' fill='none' stroke='currentColor' /></svg>
      </button>
      <button type='button' className='tb-close' aria-label='Close' title='Close' onClick={() => { void w().close() }}>
        <svg width='10' height='10' viewBox='0 0 10 10'><path d='M0 0l10 10M10 0L0 10' stroke='currentColor' strokeWidth='1.1' /></svg>
      </button>
    </div>
  )
}

export function TitleBar({ kind }: { kind: Exclude<TitleBarKind, null> }) {
  // The name follows the open drawing and its unsaved state.
  useStore(s => s.path)
  useStore(s => s.name)
  const dirty = useStore(s => s.dirty)
  const start = useStore(s => s.start)
  const canUndo = useStore(s => s.canUndo)
  const canRedo = useStore(s => s.canRedo)
  const title = start ? `${SHORT_NAME} ${VERSION}` : `${documentName()}${dirty ? ' •' : ''} — ${SHORT_NAME} ${VERSION}`
  const drag = kind === 'windows' ? { 'data-tauri-drag-region': true } : {}
  return (
    <div className={`titlebar tb-${kind}`} onMouseDown={dragBar} {...drag}>
      <div className='tb-left' {...drag}>
        {kind === 'windows' && <span className='tb-app' {...drag}>kP</span>}
        <BarButton id='new' icon='new' />
        <BarButton id='save' icon='save' />
        <span className='tb-sep' />
        <BarButton id='undo' icon='undo' off={!canUndo} />
        <BarButton id='redo' icon='redo' off={!canRedo} />
      </div>
      <div className='tb-title' title={title} {...drag}>{title}</div>
      <div className='tb-right' {...drag}>
        <ToolSearch onGo={(h: ToolHit) => window.dispatchEvent(new CustomEvent(TOOL_GO_EVENT, { detail: h }))} />
        <BarButton id='user_guide' icon='help' />
        {kind === 'windows' && <WindowButtons />}
      </div>
    </div>
  )
}
