// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// A graph: its data (pasted columns or a file), its curves and its axes,
// with the graph drawn beside them as it will be.
import { useMemo, useState } from 'react'
import { drawn, isWords, newPlot, plotSpecs, readTable, tableText, COLORS, type Axis, type Curve, type CurveKind, type Mark, type Plot } from '../core/figure/plot.ts'
import { contentRect, newScene, type GroupItem } from '../core/paint/paintModel.ts'
import { specToItem } from '../core/paint/paintOps.ts'
import { sceneToSvg } from '../core/paint/paintRender.ts'
import { firstPlot, placePlot } from '../app/figureTools.ts'
import { decode } from '../app/incoming.ts'
import { getState, setState, toast } from '../app/store.ts'
import { FONT_FAMILIES } from '../canvas/editorTools.ts'
import { pickFiles, TABLES } from '../platform/tauri.ts'
import { Row } from './FigureDialogs.tsx'
import { Frame } from './Frame.tsx'
import { ColorDrop, Num } from './StyleTools.tsx'

const close = () => setState({ dialog: null })
const KINDS: [CurveKind, string][] = [['line', 'Line'], ['points', 'Points'], ['both', 'Line and points'], ['bars', 'Bars'], ['area', 'Filled']]
const MARKS: [Mark, string][] = [['circle', 'Circle'], ['square', 'Square'], ['triangle', 'Triangle'], ['diamond', 'Diamond'], ['ring', 'Ring']]

// A limit that may be left empty: then it is worked out.
function Limit({ label, value, set }: { label: string, value?: number, set: (v?: number) => void }) {
  return <input aria-label={label} placeholder='auto' defaultValue={value ?? ''} key={String(value)} style={{ width: 70 }} spellCheck={false}
    onBlur={e => { const t = e.target.value.trim().replace(',', '.'); const v = Number(t); if (!t) set(undefined); else if (Number.isFinite(v)) set(v); else e.target.value = String(value ?? '') }}
    onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); e.currentTarget.blur() } }} />
}

export function PlotDialog({ item, data }: { item: GroupItem | null, data?: string }) {
  const [p, setP] = useState<Plot>(() => (item?.plot ? structuredClone(item.plot as Plot) : firstPlot(readTable(data ?? ''))))
  const [text, setText] = useState(() => (item ? tableText(p.cols) : data ?? ''))
  const [tab, setTab] = useState<'data' | 'curves' | 'axes' | 'look'>(item || data ? 'curves' : 'data')
  const k = getState().scene.dpi / 72
  const mm = getState().scene.dpi / 25.4
  const set = (o: Partial<Plot>) => setP(q => ({ ...q, ...o }))
  const axis = (a: 'x' | 'y', o: Partial<Axis>) => setP(q => ({ ...q, [a]: { ...q[a], ...o } }))
  const curve = (i: number, o: Partial<Curve>) => setP(q => ({ ...q, curves: q.curves.map((c, j) => (j === i ? { ...c, ...o } : c)) }))
  const take = (t: string) => {
    setText(t)
    const cols = readTable(t)
    // The same columns with other numbers keep their look.
    setP(q => (q.cols.length && q.cols.length === cols.length && q.cols.every((c, i) => isWords(c) === isWords(cols[i])) ? { ...q, cols }
      : { ...newPlot(cols, q), title: q.title, frame: q.frame, grid: q.grid, ticksIn: q.ticksIn }))
  }
  const open = async () => { const [f] = await pickFiles(TABLES); if (!f) return; const t = decode(f.bytes); if (readTable(t).length) { take(t); setTab('curves') } else toast(`No columns of numbers were found in ${f.name}.`) }
  const across = (n: number) => setP(q => {
    const old = q.xCol
    const curves = q.curves.filter(c => c.col !== n)
    if (old >= 0 && old !== n && !isWords(q.cols[old]) && !curves.some(c => c.col === old || c.err === old)) curves.push({ col: old, kind: curves[0]?.kind ?? 'line', color: COLORS[curves.length % COLORS.length], off: true })
    return { ...q, xCol: n, curves, x: { ...q.x, label: n >= 0 && !isWords(q.cols[n]) ? q.cols[n].name : '', min: undefined, max: undefined } }
  })
  const any = drawn(p).length > 0
  const url = useMemo(() => {
    if (!any) return ''
    const s = newScene(10, 10)
    s.items = plotSpecs(p).map(sp => specToItem(sp)).filter(x => x !== null)
    const b = contentRect(s), m = p.size * 0.6
    const box = { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m }
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sceneToSvg(s, box, Math.round(box.w), Math.round(box.h)))
  }, [p, any])
  const ok = () => { if (any) { close(); placePlot(p, item) } }
  const name = (i: number) => p.cols[i]?.name || `Column ${i + 1}`
  const words = isWords(p.cols[p.xCol])
  const Side = ({ a }: { a: 'x' | 'y' }) => <>
    <Row label='Label'><input value={p[a].label} aria-label='Label' style={{ width: 240 }} placeholder='Time (s), cm^-1, H_2' onChange={e => axis(a, { label: e.target.value })} /></Row>
    {!(a === 'x' && words) && <Row label='From, to'><Limit label='Lowest' value={p[a].min} set={v => axis(a, { min: v })} /> <Limit label='Highest' value={p[a].max} set={v => axis(a, { max: v })} /></Row>}
    <div className='plot-checks'>{!(a === 'x' && words) && <label className='kdlg-check'><input type='checkbox' checked={!!p[a].log} onChange={e => axis(a, { log: e.target.checked })} /> Powers of ten</label>}
      <label className='kdlg-check'><input type='checkbox' checked={!!p[a].flip} onChange={e => axis(a, { flip: e.target.checked })} /> High to low</label>
      <label className='kdlg-check'><input type='checkbox' checked={!p[a].bare} onChange={e => axis(a, { bare: !e.target.checked })} /> Numbers</label></div></>
  return <Frame title={item ? 'Edit graph' : 'Graph'} wide onEnter={ok} buttons={<><button type='button' onClick={() => void open()}>Open a file…</button><span className='kdlg-fill' /><button type='button' className='primary' disabled={!any} onClick={ok}>OK</button><button type='button' onClick={close}>Cancel</button></>}>
    <div className='plot-dlg'>
      <div className='plot-side'>
        <div className='plot-tabs' role='tablist'>{([['data', 'Data'], ['curves', 'Curves'], ['axes', 'Axes'], ['look', 'Look']] as const).map(([id, n]) => <button type='button' role='tab' key={id} aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{n}</button>)}</div>
        {tab === 'data' && <><textarea autoFocus className='plot-data' aria-label='Data' translate='no' spellCheck={false} wrap='off' value={text} placeholder={'Time (s)\tSignal\terror\n0\t1.2\t0.1\n1\t2.9\t0.2\n2\t4.1\t0.2'} onChange={e => take(e.target.value)} />
          <p className='kdlg-note'>{p.cols.length ? `${p.cols.length} columns, ${Math.max(0, ...p.cols.map(c => c.v.length))} rows` : 'Paste columns from a spreadsheet, or open a CSV or text file. Names go in the first row; a column called error or SD makes error bars.'}</p></>}
        {tab === 'curves' && <>
          <Row label='Horizontal'><select value={p.xCol} translate='no' onChange={e => across(Number(e.target.value))}>{p.cols.map((_, i) => <option key={i} value={i}>{name(i)}</option>)}<option value={-1}>1, 2, 3…</option></select></Row>
          <div className='plot-curves'>{p.curves.map((c, i) => <div key={c.col} className={'plot-curve' + (c.off ? ' off' : '')}>
            <label className='kdlg-check'><input type='checkbox' checked={!c.off} onChange={e => curve(i, { off: !e.target.checked })} /> <b translate='no'>{name(c.col)}</b></label>
            {!c.off && <div><ColorDrop label='Colour' value={c.color} opacity={false} onPick={v => { if (v) curve(i, { color: v }) }} />
              <select aria-label='Drawn as' value={c.kind} onChange={e => curve(i, { kind: e.target.value as CurveKind })}>{KINDS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
              {(c.kind === 'points' || c.kind === 'both') && <select aria-label='Points' value={c.mark ?? 'circle'} onChange={e => curve(i, { mark: e.target.value as Mark })}>{MARKS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>}
              {(c.kind === 'line' || c.kind === 'both') && <label className='kdlg-check'><input type='checkbox' checked={!!c.dash} onChange={e => curve(i, { dash: e.target.checked })} /> Dashed</label>}
              <select aria-label='Error bars' title='Error bars' value={c.err ?? ''} onChange={e => curve(i, { err: e.target.value === '' ? undefined : Number(e.target.value) })}><option value=''>No error bars</option>{p.cols.map((q, j) => (j !== c.col && j !== p.xCol && !isWords(q) ? <option key={j} value={j}>± {name(j)}</option> : null))}</select></div>}
          </div>)}</div>
          {!p.curves.length && <p className='kdlg-note'>Paste the data first.</p>}</>}
        {tab === 'axes' && <><h4>Horizontal axis</h4>{Side({ a: 'x' })}<h4>Vertical axis</h4>{Side({ a: 'y' })}</>}
        {tab === 'look' && <>
          <Row label='Title'><input value={p.title} aria-label='Title' style={{ width: 240 }} onChange={e => set({ title: e.target.value })} /></Row>
          <Row label='Size'><Num label='Width, mm' value={p.w / mm} min={5} max={2000} unit='mm' width={78} onSet={v => set({ w: v * mm })} /> × <Num label='Height, mm' value={p.h / mm} min={5} max={2000} unit='mm' width={78} onSet={v => set({ h: v * mm })} /></Row>
          <Row label='Text'><select aria-label='Font' translate='no' value={p.family} onChange={e => set({ family: e.target.value })}>{[...new Set([p.family, ...FONT_FAMILIES])].map(f => <option key={f}>{f}</option>)}</select> <Num label='Text size, points' value={p.size / k} min={3} max={60} step={0.5} unit='pt' width={70} onSet={v => set({ size: v * k })} /></Row>
          <Row label='Lines'><Num label='Line width, points' value={p.line / k} min={0.1} max={10} step={0.25} unit='pt' width={78} onSet={v => set({ line: v * k })} /></Row>
          <Row label='Frame'><select value={p.frame} onChange={e => set({ frame: e.target.value as Plot['frame'] })}><option value='box'>All around</option><option value='axes'>Left and below</option></select></Row>
          <Row label='Ticks'><select value={p.ticksIn ? 'in' : 'out'} onChange={e => set({ ticksIn: e.target.value === 'in' })}><option value='in'>Inwards</option><option value='out'>Outwards</option></select></Row>
          <Row label='Key'><select value={p.legend} onChange={e => set({ legend: e.target.value as Plot['legend'] })}><option value='none'>None</option><option value='tr'>Top right</option><option value='tl'>Top left</option><option value='br'>Bottom right</option><option value='bl'>Bottom left</option></select></Row>
          <label className='kdlg-check'><input type='checkbox' checked={p.grid} onChange={e => set({ grid: e.target.checked })} /> Grid lines</label></>}
      </div>
      <div className='kdlg-shot plot'>{url ? <img src={url} alt='The graph' /> : <p className='kdlg-note'>The graph shows here.</p>}</div>
    </div>
  </Frame>
}
