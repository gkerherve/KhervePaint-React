// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The window: title bar, ribbon, the page between its two panels, status
// bar. The keyboard and the clipboard are listened to here.
import { useEffect } from 'react'
import { isTable } from './core/figure/plot.ts'
import { isLine } from './core/paint/paintModel.ts'
import { isLattice } from './core/three/models.ts'
import { runAction } from './app/actions.tsx'
import { copy, cut, nudge, remove, scene } from './app/doc.ts'
import { putPicture } from './app/insert.ts'
import { commandForKey, editorOwns } from './app/shortcuts.ts'
import { getState, setState, useStore } from './app/store.ts'
import { Canvas } from './canvas/Canvas.tsx'
import { AppDialogs } from './ui/AppDialogs.tsx'
import { DialogHost } from './ui/Dialogs.tsx'
import { LinkBar } from './ui/LinkBar.tsx'
import { ObjectsPanel } from './ui/ObjectsPanel.tsx'
import { Ribbon } from './ui/Ribbon.tsx'
import type { ContextKind } from './ui/ribbonModel.ts'
import { SidePanel } from './ui/SidePanel.tsx'
import { StartPage } from './ui/StartPage.tsx'
import { StatusBar } from './ui/StatusBar.tsx'
import { TitleBar, titleBarKind } from './ui/TitleBar.tsx'
import { useCommandState } from './ui/commands.ts'

const inField = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
const busy = () => !!getState().dialog || !!document.querySelector('.dlg-backdrop') || getState().start

function onKey(e: KeyboardEvent): void {
  if (e.defaultPrevented) return
  const id = commandForKey(e)
  // New, Open, Save and the guide work everywhere.
  if (busy() && !(id && /^(new|open|user_guide)$/.test(id))) return
  if (inField(e.target)) {
    const range = e.target instanceof HTMLInputElement && e.target.type === 'range'
    if (!range && (!id || editorOwns(e, id) || !(e.ctrlKey || e.metaKey || /^F\d+$/.test(e.key)) || /^(select_all|copy|cut|paste)$/.test(id))) return
  }
  if (id) { e.preventDefault(); void runAction(id); return }
  if ((e.key === 'Delete' || e.key === 'Backspace') && getState().sel.length) { e.preventDefault(); remove(); return }
  const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]
  if (by && getState().sel.length && !inField(e.target)) {
    e.preventDefault()
    const s = scene()
    // A step is 0.25 mm, 2 mm with Shift, or one square of the grid.
    const step = (s.snap ? s.gridMm : e.shiftKey ? 2 : 0.25) / 25.4 * s.dpi
    nudge(by[0] * step, by[1] * step)
  }
}
function onCopy(e: ClipboardEvent): void {
  if (inField(e.target) || busy() || !getState().sel.length) return
  e.preventDefault()
  e.clipboardData?.setData('text/plain', 'kPaint objects')
  if (e.type === 'cut') cut()
  else copy()
}
function onPaste(e: ClipboardEvent): void {
  if (inField(e.target) || busy()) return
  e.preventDefault()
  const text = e.clipboardData?.getData('text/plain') ?? ''
  // Spreadsheets add a picture of the cells.
  if (isTable(text)) { setState({ dialog: { kind: 'plot', data: text } }); return }
  const file = [...(e.clipboardData?.files ?? [])].find(f => f.type.startsWith('image/'))
  if (file) { void putPicture('Pasted picture', file); return }
  if (/^\s*(<\?xml|<svg)/.test(text)) { void putPicture('pasted.svg', new TextEncoder().encode(text)); return }
  void runAction('paste')
}

function contextOf(): ContextKind | null {
  const { sel } = getState()
  if (sel.length !== 1) return null
  const it = sel[0]
  if (it.type === 'image') return 'image'
  if (it.type === 'group') return it.solid ? 'solid' : it.model ? (isLattice(it) ? 'crystal' : 'molecule') : it.reaction ? 'reaction' : null
  return isLine(it) || it.type === 'text' ? null : 'shape'
}

export default function App() {
  const cmd = useCommandState()
  const context = useStore(contextOf)
  const start = useStore(s => s.start)
  const objects = useStore(s => s.settings.objectsPanel)
  const props = useStore(s => s.settings.propsPanel)
  const note = useStore(s => s.toast)
  const bar = titleBarKind()
  useEffect(() => {
    window.addEventListener('keydown', onKey)
    document.addEventListener('copy', onCopy)
    document.addEventListener('cut', onCopy)
    document.addEventListener('paste', onPaste)
    // A file dropped beside the page must not replace the app.
    const stop = (e: DragEvent) => { if (!e.defaultPrevented) e.preventDefault() }
    window.addEventListener('dragover', stop)
    window.addEventListener('drop', stop)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('copy', onCopy); document.removeEventListener('cut', onCopy); document.removeEventListener('paste', onPaste)
      window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop)
    }
  }, [])
  return (
    <div className='window'>
      {bar && <TitleBar kind={bar} />}
      {start ? <StartPage /> : <>
        <Ribbon cmd={cmd} context={context} titleBar={!!bar} />
        <LinkBar /><div className='work'>{objects && <ObjectsPanel />}<Canvas />{props && <SidePanel />}</div>
      </>}
      <StatusBar />
      <AppDialogs />
      <DialogHost />
      {note && <div className='toast' role='status'>{note}</div>}
    </div>
  )
}
