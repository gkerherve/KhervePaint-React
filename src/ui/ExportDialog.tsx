// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Export, and the figure held against what a journal asks for.
import { useMemo, useState } from 'react'
import { contentRect } from '../core/paint/paintModel.ts'
import { sceneToSvg } from '../core/paint/paintRender.ts'
import { checkFigure, fits, guessJournal, journalOf, JOURNALS, repair, type Issue, type Journal } from '../core/figure/journal.ts'
import { capture, select } from '../app/doc.ts'
import { exportDrawing, exportRect, type ExportKind } from '../app/file.ts'
import { getState, setSettings, setState, toast, useStore } from '../app/store.ts'
import { Row } from './FigureDialogs.tsx'
import { Frame } from './Frame.tsx'

const close = () => setState({ dialog: null })
const n = (v: number) => String(+v.toFixed(v < 10 ? 2 : 0))
// The journal picked last when the page is as wide as a column of it, else
// the one with such a column.
const nowFor = () => {
  const { scene, settings } = getState()
  if (settings.journal === 'none') return null
  const last = journalOf(settings.journal ?? '')
  return last && fits(scene, last) ? last : guessJournal(scene) ?? last
}

function JournalPick({ j, onPick }: { j: Journal | null, onPick: (j: Journal | null) => void }) {
  return <Row label='Journal'><select value={j?.id ?? ''} onChange={e => { onPick(journalOf(e.target.value)); setSettings({ journal: e.target.value || 'none' }) }}><option value=''>None</option>{JOURNALS.map(q => <option key={q.id} value={q.id} translate='no'>{q.name}</option>)}</select></Row>
}
function say(i: Issue, j: Journal): string {
  const many = i.items.length
  switch (i.kind) {
    case 'text': return `Letters down to ${n(i.worst)} pt; at least ${j.text} pt is asked for.`
    case 'line': return `Lines down to ${n(i.worst)} pt; at least ${j.line} pt is asked for.`
    case 'photo': return `A picture has only ${n(i.worst)} dpi at this size; ${j.photo} dpi is asked for.`
    case 'export': return `Exported at ${i.worst} dpi; ${Math.max(j.art, j.photo)} dpi is asked for a figure with letters and lines.`
    case 'width': return `The page is ${n(i.worst)} mm wide; the widest column is ${Math.max(...j.widths)} mm.`
    case 'height': return `The page is ${n(i.worst)} mm high; ${j.height} mm is the most.`
    case 'off': return many > 1 ? `${many} objects reach over the edge of the page.` : 'An object reaches over the edge of the page.'
    case 'font': return 'Some letters are not in Helvetica, Arial, Times or Courier.'
  }
}
function Issues({ list, j }: { list: Issue[], j: Journal }) {
  return <ul className='chk'>{list.map(i => <li key={i.kind}><span>{say(i, j)}</span>{!!i.items.length && <button type='button' onClick={() => { close(); select(i.items) }}>Show</button>}</li>)}</ul>
}

export function CheckDialog() {
  const s = useStore(q => q.scene)
  useStore(q => q.tick)
  const [j, setJ] = useState<Journal | null>(() => nowFor() ?? JOURNALS[0])
  const list = j ? checkFigure(s, j) : []
  const mend = () => { if (!j) return; const all = repair(s, j); capture(); if (!all) toast('The rest is in objects with their own settings: graphs, equations, library objects.', 6000) }
  const small = list.some(i => i.kind === 'text' || i.kind === 'line')
  return <Frame title='Check for a journal' onEnter={close} buttons={<>{small && <button type='button' onClick={mend}>Enlarge letters and lines</button>}<span className='kdlg-fill' /><button type='button' onClick={() => setState({ dialog: { kind: 'export' } })}>Export…</button><button type='button' className='primary' onClick={close}>Close</button></>}>
    <JournalPick j={j} onPick={setJ} />
    {j && <>
      <p className='kdlg-note'>{`Letters from ${j.text} pt, lines from ${j.line} pt, pictures from ${j.photo} dpi, up to ${Math.max(...j.widths)} × ${j.height} mm.`}</p>
      {list.length ? <Issues list={list} j={j} /> : <p className='chk-ok'>Nothing to change.</p>}
      <p className='kdlg-note'>{j.usual ? 'These are the usual values: see the journal’s own page for authors.' : 'The publisher’s general values: the journal’s own page for authors has the last word.'}</p>
    </>}
  </Frame>
}

const KINDS: [ExportKind, string][] = [['png', 'PNG'], ['tif', 'TIFF'], ['jpg', 'JPEG'], ['pdf', 'PDF'], ['eps', 'EPS'], ['svg', 'SVG']]
const ABOUT: Record<ExportKind, string> = { png: 'A picture with sharp edges: figures, slides, web pages.', tif: 'The picture most journals ask for, without any loss.', jpg: 'A smaller picture without transparency.', pdf: 'A one-page document at the drawing’s real size; lines stay sharp at any zoom.',
  eps: 'Lines and letters as outlines, for journals and Illustrator. See-through parts become a picture at 600 dpi.', svg: 'A drawing other programs can edit.' }
export function ExportDialog() {
  const s = getState().scene
  const [kind, setKind] = useState<ExportKind>(getState().settings.exportKind ?? 'png')
  const [dpi, setDpi] = useState(Math.max(300, s.dpi))
  const [clear, setClear] = useState(false)
  const [crop, setCrop] = useState(false)
  const [j, setJ] = useState(nowFor)
  const r = exportRect(s, crop)
  const mm = (px: number) => (px / s.dpi * 25.4).toFixed(1)
  const raster = kind === 'png' || kind === 'jpg' || kind === 'tif'
  const canClear = kind === 'png' || kind === 'svg' || kind === 'tif'
  const url = useMemo(() => { const k = 300 / Math.max(r.w, r.h); return 'data:image/svg+xml,' + encodeURIComponent(sceneToSvg(s, r, r.w * k, r.h * k, { background: clear && canClear ? null : '#ffffff' })) }, [s, crop, clear, canClear]) // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => (j && contentRect(s).w > 0 ? checkFigure(s, j, raster ? dpi : 0) : []), [s, j, raster, dpi])
  const [busy, setBusy] = useState(false)
  const go = async () => { setBusy(true); setSettings({ exportKind: kind }); const ok = await exportDrawing({ kind, dpi, transparent: clear && canClear, crop }).finally(() => setBusy(false)); if (ok) close() }
  return <Frame title='Export' onEnter={() => void go()} buttons={<><button type='button' className='primary' disabled={busy} onClick={() => void go()}>{busy ? 'Exporting…' : 'Export…'}</button><button type='button' onClick={close}>Cancel</button></>}>
    <div className='kdlg-kinds' role='radiogroup' aria-label='Format'>{KINDS.map(([k, name]) => <button type='button' role='radio' aria-checked={kind === k} key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{name}</button>)}</div>
    <div className='kdlg-cols'><div>
      <p className='kdlg-note'>{ABOUT[kind]}</p>
      {raster && <Row label='Resolution'><select value={dpi} onChange={e => setDpi(+e.target.value)}>{[...new Set([96, 150, 300, 500, 600, 1000, 1200, s.dpi])].sort((a, b) => a - b).map(d => <option key={d} value={d}>{d} dpi</option>)}</select></Row>}
      <JournalPick j={j} onPick={setJ} />
      <label className='kdlg-check'><input type='checkbox' checked={crop} onChange={e => setCrop(e.target.checked)} /> Only what is drawn, without the margins</label>
      {canClear && <label className='kdlg-check'><input type='checkbox' checked={clear} onChange={e => setClear(e.target.checked)} /> Clear background</label>}
      <p className='kdlg-note'>{mm(r.w)} × {mm(r.h)} mm{raster ? `, ${Math.round(r.w * dpi / s.dpi)} × ${Math.round(r.h * dpi / s.dpi)} px` : ''}</p>
    </div><div className={'kdlg-shot' + (clear && canClear ? ' clear' : '')}><img src={url} alt='Preview' /></div></div>
    {j && !!list.length && <Issues list={list} j={j} />}
  </Frame>
}
