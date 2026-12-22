// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The keyboard shortcuts of the ribbon's commands (Ctrl is Cmd on a Mac).
// Letters pick tools; they stay with a field while one is typed in.
import { COMMANDS } from '../ui/ribbonModel.ts'

function keyOf(e: KeyboardEvent): string {
  const parts: string[] = []
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl')
  if (e.shiftKey) parts.push('Shift')
  if (e.altKey) parts.push('Alt')
  let k = e.key
  if (k === 'Enter') k = 'Enter'
  else if (k === 'ArrowUp') k = 'Up'
  else if (k === 'ArrowDown') k = 'Down'
  else if (k.length === 1) k = k.toUpperCase()
  // Shift changes the character: Ctrl+Shift+= arrives as "+".
  if (k === '+') k = '='
  if (k === '_') k = '-'
  parts.push(k)
  return parts.join('+')
}

const norm = (s: string) => s.split('+').map(p => (p.length === 1 ? p.toUpperCase() : p)).join('+').replace('Return', 'Enter')

export function commandForKey(e: KeyboardEvent): string | null {
  const key = keyOf(e)
  const hits = Object.values(COMMANDS).filter(c => c.shortcut && norm(c.shortcut) === key)
  return hits[0]?.id ?? null
}

// Keys an editor handles itself (its own undo, a note's formatting).
export function editorOwns(e: KeyboardEvent, id: string): boolean {
  const t = e.target as HTMLElement | null
  const editing = !!t && (t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')
  if (!editing) return false
  if (id === 'undo' || id === 'redo') return true
  // Plain fields (a dialog, the search box) keep every key.
  if (t!.tagName === 'INPUT') return true
  return false
}

