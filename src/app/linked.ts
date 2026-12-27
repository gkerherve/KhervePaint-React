// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Drawings that others use. kBook opens a cell's drawing here as a file of
// its own and takes every save back; a drawing in a document keeps a PDF or
// PNG beside it, written again at each save; and a file changed elsewhere
// is read again.
import { baseName, fileInfo, isTauri, pageLog, readText, writeBinary } from '../platform/tauri.ts'
import { SHORT_NAME } from '../version.ts'
import { askChoice } from '../ui/Dialogs.tsx'
import { exportBytes, openText, save } from './file.ts'
import { getState, toast } from './store.ts'

export type Beside = 'pdf' | 'png'
// The app a drawing goes back to, by where that app keeps it.
export const hostOf = (path: string | null): string | null => (path && /[\\/]kbook-open[\\/]cell-[^\\/]+[\\/][^\\/]+$/i.test(path) ? 'kBook' : null)
export const besidePath = (path: string, kind: Beside) => path.replace(/\.[^.\\/]*$/, '') + '.' + kind

// The pictures beside a drawing that was just saved.
export async function writeBeside(path: string): Promise<void> {
  const s = getState().scene
  for (const kind of s.beside ?? []) {
    try { await writeBinary(besidePath(path, kind), await exportBytes({ kind, dpi: Math.max(300, s.dpi), transparent: false, crop: false })) }
    catch (e) { toast(`The ${kind.toUpperCase()} beside the drawing could not be written: ${e instanceof Error ? e.message : e}`, 8000) }
  }
}

// ── a file changed by another program ──
let known: { path: string, at: number | null } | null = null
export async function noteFile(path: string | null): Promise<void> { known = path ? { path, at: (await fileInfo(path)).modified } : null }
let busy = false
export async function lookAgain(): Promise<void> {
  const { path, dialog, editing } = getState()
  if (busy || !path || !known || known.path !== path || dialog || editing) return
  busy = true
  try {
    const now = await fileInfo(path)
    if (!now.exists || now.modified === known.at || known.path !== getState().path) return
    // Let the other program finish writing.
    await new Promise(r => setTimeout(r, 300))
    const at = (await fileInfo(path)).modified
    const text = await readText(path)
    if (getState().path !== path) return
    if (getState().dirty && await askChoice(SHORT_NAME, `“${baseName(path)}” was changed by another program. Read it again and lose the changes made here?`, ['Read It Again', 'Keep Mine']) !== 0) { known.at = at; return }
    // One not written to its end fails here and is read at the next look.
    openText(text, baseName(path), path)
    known = { path, at }
    toast(`${baseName(path)} was changed by another program and read again.`)
  } catch (e) { pageLog('linked:', e) } finally { busy = false }
}
export function startLinked(): void {
  if (!isTauri) return
  window.addEventListener('focus', () => void lookAgain())
  setInterval(() => { if (document.hasFocus()) void lookAgain() }, 3000)
}

export async function giveBack(close: boolean): Promise<void> {
  if (!(await save()) || !close) return
  // What the other app reads comes a moment after the save.
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  await getCurrentWindow().close()
}
