// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The dialogs that put a figure together: the scale of a picture, a scale
// bar, panel letters.
import { useState, type ReactNode } from 'react'
import { fmt, PANEL_STYLES, UNITS, type ScaleBar } from '../core/figure/measure.ts'
import type { GroupItem, ImageItem } from '../core/paint/paintModel.ts'
import { letterPanels, newBar, panelTargets, pickedPicture, placeBar, setScale } from '../app/figureTools.ts'
import { getState, setSettings, setState } from '../app/store.ts'
import { Frame } from './Frame.tsx'
import { Num } from './StyleTools.tsx'

const close = () => setState({ dialog: null })
export const Row = ({ label, children }: { label: string, children: ReactNode }) => <div className='kdlg-row'><span>{label}</span><div>{children}</div></div>
const UnitPick = ({ value, set }: { value: string, set: (u: string) => void }) => <select aria-label='Unit' value={value} translate='no' onChange={e => set(e.target.value)}>{Object.keys(UNITS).map(u => <option key={u}>{u}</option>)}</select>

// `px`: a length already drawn on the picture, in its pixels.
export function ScaleDialog({ pic, px }: { pic: ImageItem, px?: number }) {
  const [unit, setUnit] = useState(pic.calib?.unit ?? 'µm')
  const across = px ?? pic._w ?? 1
  const [v, setV] = useState(pic.calib ? +(pic.calib.per * across).toPrecision(5) : px ? 1 : 0)
  const ok = () => { if (v > 0) { close(); setScale(pic, v / across, unit) } }
  const draw = () => { close(); setState({ tool: 'set_scale', placing: null, mode: null, sel: [] }) }
  return <Frame title='Scale of the picture' onEnter={ok} buttons={<>{!px && <button type='button' onClick={draw}>Draw a known length…</button>}<span className='kdlg-fill' /><button type='button' className='primary' disabled={!(v > 0)} onClick={ok}>OK</button><button type='button' onClick={close}>Cancel</button></>}>
    <Row label={px ? 'The line is' : 'The whole width is'}><Num label={px ? 'Length of the line' : 'Width of the picture'} value={v} min={0} width={96} onSet={setV} /> <UnitPick value={unit} set={setUnit} /></Row>
    {v > 0 && <p className='kdlg-note' translate='no'>1 px = {fmt(v / across)} {unit}</p>}
    <p className='kdlg-note'>{px ? 'Type what the line you drew measures.' : 'Type the field of view, or draw along the scale bar the microscope printed and type its length.'}</p>
  </Frame>
}

export function ScaleBarDialog({ item }: { item: GroupItem | null }) {
  const [pic] = useState(() => (item ? null : pickedPicture()))
  const [b, setB] = useState<ScaleBar>(() => (item?.scalebar ? structuredClone(item.scalebar as ScaleBar) : newBar(pic)))
  const set = (p: Partial<ScaleBar>) => setB(o => ({ ...o, ...p }))
  const k = getState().scene.dpi / 72
  const ok = () => { close(); placeBar(b, item, pic) }
  const noScale = !b.image && !item
  return <Frame title='Scale bar' onEnter={ok} buttons={<><button type='button' className='primary' onClick={ok}>OK</button><button type='button' onClick={close}>Cancel</button></>}>
    {noScale && <p className='kdlg-note'>{pic ? 'This picture has no scale yet, so the bar shows printed millimetres.' : 'No picture is picked, so the bar shows printed millimetres.'} {pic && <button type='button' className='pp-btn' onClick={() => setState({ dialog: { kind: 'scale', data: { pic } } })}>Set its scale…</button>}</p>}
    <Row label='Length'><Num label='Length of the bar' value={b.length} min={1e-6} width={84} onSet={v => set({ length: v })} /> <UnitPick value={b.unit} set={u => set({ unit: u })} /></Row>
    <Row label='Colour'><select value={b.color} onChange={e => set({ color: e.target.value })}>{[['#ffffff', 'White'], ['#000000', 'Black'], ['#ffd21f', 'Yellow'], ['#e0301e', 'Red']].map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Row>
    <Row label='Text'><Num label='Text size, points' value={b.size / k} min={2} max={72} unit='pt' width={74} onSet={v => set({ size: v * k })} /></Row>
    <Row label='Thickness'><Num label='Bar thickness, points' value={b.thick / k} min={0.2} max={40} step={0.5} unit='pt' width={74} onSet={v => set({ thick: v * k })} /></Row>
    <label className='kdlg-check'><input type='checkbox' checked={b.box} onChange={e => set({ box: e.target.checked })} /> A box behind it</label>
  </Frame>
}

export function PanelsDialog() {
  const [o, setO] = useState(() => getState().settings.panels)
  const n = panelTargets().length
  const set = (p: Partial<typeof o>) => setO(x => ({ ...x, ...p }))
  const ok = () => { setSettings({ panels: o }); close(); letterPanels(o) }
  return <Frame title='Panel letters' onEnter={ok} buttons={<><button type='button' className='primary' disabled={!n} onClick={ok}>OK</button><button type='button' onClick={close}>Cancel</button></>}>
    <Row label='Letters'><select autoFocus value={o.style} onChange={e => set({ style: e.target.value })}>{PANEL_STYLES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Row>
    <Row label='Size'><Num label='Letter size, points' value={o.size} min={2} max={72} unit='pt' width={74} onSet={v => set({ size: v })} /></Row>
    <Row label='Place'><select value={o.inside ? 'in' : 'out'} onChange={e => set({ inside: e.target.value === 'in' })}><option value='out'>Above the corner</option><option value='in'>Inside the corner</option></select></Row>
    <Row label='Colour'><select value={o.color} onChange={e => set({ color: e.target.value })}><option value='#ff000000'>Black</option><option value='#ffffffff'>White</option></select></Row>
    <label className='kdlg-check'><input type='checkbox' checked={o.bold} onChange={e => set({ bold: e.target.checked })} /> Bold</label>
    <p className='kdlg-note'>{n ? `${n} panels, lettered row by row from the top left. The letters move with their panels.` : 'Put the pictures or graphs of the figure on the page first.'}</p>
  </Frame>
}
