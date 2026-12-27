// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Crash recovery. While a drawing has unsaved changes, a copy of it is kept
// aside, a moment after each change; saving or giving it up removes the
// copy. One still there at the start is of a kPaint that stopped before.
import { dictToScene } from '../core/paint/paintSvg.ts'
import { clearCopy, keepCopy, leftCopies, pageLog, removeCopy } from '../platform/tauri.ts'
import { SHORT_NAME } from '../version.ts'
import { askChoice } from '../ui/Dialogs.tsx'
import { currentSnapshot } from './doc.ts'
import { documentName, show } from './file.ts'
import { whenText } from './recent.ts'
import { getState, subscribe } from './store.ts'

interface Copy { name: string, title: string, path: string | null, when: number, scene: string }

const PAUSE = 1500
let timer = 0
let kept = ''
// One write at a time, in order.
let work: Promise<unknown> = Promise.resolve()
const queue = (job: () => Promise<unknown>) => { work = work.then(job).catch(e => pageLog('recovery:', e)); return work }

export function keepNow(): Promise<unknown> {
  clearTimeout(timer)
  timer = 0
  const { dirty, name, path } = getState()
  const scene = dirty ? currentSnapshot() : ''
  if (scene === kept) return work
  kept = scene
  if (!scene) return queue(clearCopy)
  const copy: Copy = { name, title: documentName(), path, when: Date.now(), scene }
  return queue(() => keepCopy(JSON.stringify(copy)))
}
export function startRecovery(): void {
  subscribe(() => {
    const { dirty } = getState()
    if (!dirty && kept) void keepNow()
    else if (dirty && !timer && currentSnapshot() !== kept) timer = window.setTimeout(() => void keepNow(), PAUSE)
  })
}
// The window closes and its changes were saved or given up.
export function dropCopy(): Promise<unknown> { clearTimeout(timer); kept = ''; return queue(clearCopy) }

// At the start: offer the newest copy left. The others wait for next time.
export async function offerRecovery(): Promise<boolean> {
  for (const [file, text] of await leftCopies()) {
    let copy: Copy, scene
    try { copy = JSON.parse(text) as Copy; scene = dictToScene(JSON.parse(copy.scene)) } catch (e) { pageLog('recovery: unreadable copy', file, e); continue }
    const k = await askChoice(SHORT_NAME, `kPaint closed before “${copy.title}” was saved. Last change: ${whenText(copy.when)}. Bring the drawing back?`, ['Bring It Back', 'Delete It', 'Not Now'])
    if (k === 2) return false
    if (k === 1) { await removeCopy(file); continue }
    show(scene, copy.path, copy.name, false)
    // Kept anew under this window before the old copy goes.
    await keepNow()
    await removeCopy(file)
    return true
  }
  return false
}
