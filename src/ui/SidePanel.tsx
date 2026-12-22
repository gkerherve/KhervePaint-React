// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The panel at the right: the properties of what is picked (or of the
// page), and the list of everything on the page, front first.
import { canLabel, hasLabel, isLine, vectorItems, type GroupItem, type ImageItem, type Item, type LineItem, type TextItem } from '../core/paint/paintModel.ts'
import { REPR_MODES } from '../core/mol/repr.ts'
import { canStack, changeModel, crystalLabel, isCrystal, modelOf } from '../core/three/models.ts'
import { MESHES } from '../core/three/mesh.ts'
import { changeSolid, solidOf } from '../core/three/solids.ts'
import { boundsOf, capture, edit, inkRect, moveTo, redraw, resizeTo, rotateTo, select, setPage, touch } from '../app/doc.ts'
import { catalogItem } from '../app/catalog.ts'
import { editItem } from '../app/context.ts'
import { turn } from '../app/insert.ts'
import { runAction } from '../app/actions.tsx'
import { setSettings, setState, useStore } from '../app/store.ts'
import { TYPE_NAMES } from '../canvas/editorTools.ts'
import { COMMANDS } from './ribbonModel.ts'
import { DashDrop, FillTools, FontTools, HeadDrop, LineTools, Num, PageSize, SolidColor, WidthDrop } from './StyleTools.tsx'
import { pictureOf } from './Thumb.tsx'
import './panels.css'

export function nameOf(it: Item): string {
  if (it.symbol) { const c = catalogItem(it.symbol); if (c) return c.label }
  const s = solidOf(it)
  if (s) return MESHES[s.name]?.[0] ?? (s.name === 'revolve' ? 'Revolved shape' : 'Extruded shape')
  if (it.type === 'group') {
    if (it.model) return isCrystal(String(it.model)) ? crystalLabel(String(it.model)) : String(it.model)
    if (it.reaction) return 'Reaction'
    return `Group of ${it.children.length}`
  }
  if (it.type === 'text') return it.text.split('\n')[0].slice(0, 40) || 'Text'
  const label = 'label' in it && typeof it.label === 'string' ? it.label.split('\n')[0] : ''
  const kind = 'kind' in it && typeof it.kind === 'string' ? COMMANDS[`tool:${it.kind}`]?.text : undefined
  const base = kind ?? (it.type === 'line' && it.bend ? 'Curved line' : TYPE_NAMES[it.type])
  return label ? `${base}: ${label}` : base
}

const Field = ({ label, children }: { label: string, children: React.ReactNode }) => <div className='pp-field'><span>{label}</span><div>{children}</div></div>
const Box = ({ title, children }: { title: string, children: React.ReactNode }) => <section className='pp-box'><h3>{title}</h3>{children}</section>
const Check = ({ label, on, set }: { label: string, on: boolean, set: (v: boolean) => void }) => <label className='pp-check'><input type='checkbox' checked={on} onChange={e => set(e.target.checked)} />{label}</label>

function Place({ sel, dpi }: { sel: Item[], dpi: number }) {
  const mm = dpi / 25.4
  const one = sel.length === 1 ? sel[0] : null
  const r = one ? inkRect(one) : boundsOf(sel)!
  const move = (x: number | null, y: number | null) => {
    if (one) { moveTo(one, x, y); return }
    for (const it of sel) it.pos = { x: it.pos.x + (x === null ? 0 : x - r.x), y: it.pos.y + (y === null ? 0 : y - r.y) }
    capture(true)
  }
  const fixed = one && (one.type === 'group' || one.type === 'image' || one.type === 'text')
  const size = (w: number, h: number, by: 'w' | 'h') => { if (!one) return; const k = by === 'w' ? w / r.w : h / r.h; if (fixed) resizeTo(one, r.w * k, r.h * k); else resizeTo(one, w, h) }
  const op = Math.round((one ? one.opacity : sel.reduce((n, i) => n + i.opacity, 0) / sel.length) * 100)
  const fade = (v: number, done: boolean) => { for (const it of sel) { it.opacity = v / 100; touch(it) } if (done) capture(); else redraw() }
  return <Box title='Place and size'>
    <div className='pp-xy'>
      <Field label='X'><Num label='Left, mm' value={r.x / mm} unit='mm' width={76} onSet={v => move(v * mm, null)} /></Field>
      <Field label='Y'><Num label='Top, mm' value={r.y / mm} unit='mm' width={76} onSet={v => move(null, v * mm)} /></Field>
      {one && <><Field label='W'><Num label='Width, mm' value={r.w / mm} min={0.01} unit='mm' width={76} onSet={v => size(v * mm, r.h, 'w')} /></Field>
        <Field label='H'><Num label='Height, mm' value={r.h / mm} min={0.01} unit='mm' width={76} onSet={v => size(r.w, v * mm, 'h')} /></Field>
        <Field label='Turn'><Num label='Rotation, degrees' value={one.rotation} unit='°' step={15} width={76} onSet={v => rotateTo(one, v)} /></Field></>}
    </div>
    <Field label='Opacity'><input type='range' min={5} max={100} value={op} aria-label='Opacity' onChange={e => fade(+e.target.value, false)} onPointerUp={e => fade(+(e.target as HTMLInputElement).value, true)} onKeyUp={e => fade(+(e.target as HTMLInputElement).value, true)} /> <em>{op} %</em></Field>
  </Box>
}

function DimensionBox({ it }: { it: LineItem }) {
  const d = it as LineItem & { capStyle?: string, extension?: boolean, unit?: string, decimals?: number, prefix?: string, suffix?: string }
  return <Box title='Dimension'>
    <Field label='Ends'><select value={d.capStyle ?? 'arrows'} onChange={e => edit(it, { capStyle: e.target.value })}>{[['arrows', 'Arrows'], ['ticks', 'Ticks'], ['dots', 'Dots'], ['none', 'None']].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></Field>
    <Field label='Unit'><select value={d.unit ?? 'mm'} onChange={e => edit(it, { unit: e.target.value })}>{['mm', 'cm', 'in'].map(u => <option key={u}>{u}</option>)}</select> <Num label='Decimals' value={d.decimals ?? 1} min={0} max={4} width={44} onSet={v => edit(it, { decimals: Math.round(v) })} /></Field>
    <Field label='Before'><input className='st-hex' defaultValue={d.prefix ?? ''} key={'p' + d.prefix} onBlur={e => { if (e.target.value !== (d.prefix ?? '')) edit(it, { prefix: e.target.value }) }} /></Field>
    <Field label='After'><input className='st-hex' defaultValue={d.suffix ?? ''} key={'s' + d.suffix} onBlur={e => { if (e.target.value !== (d.suffix ?? '')) edit(it, { suffix: e.target.value }) }} /></Field>
    <Check label='Witness lines' on={!!d.extension} set={v => edit(it, { extension: v })} />
  </Box>
}
function SolidBox({ it }: { it: GroupItem }) {
  const t = solidOf(it)!
  const deg = 180 / Math.PI
  return <Box title='3D object'>
    <Field label='Colour'><SolidColor /></Field>
    <Field label='Material'><select value={t.material ?? 'plastic'} onChange={e => void runAction('material:' + e.target.value)}>{COMMANDS.materials.menu!.map(m => (typeof m === 'string' ? null : <option key={m.command} value={m.command!.slice(9)}>{m.text}</option>))}</select></Field>
    <Field label='Turned'><Num label='Round, degrees' value={t.az * deg} unit='°' step={15} width={62} onSet={v => { turn(it, v / deg, t.el); capture() }} /> <Num label='Tilt, degrees' value={t.el * deg} unit='°' step={15} min={-90} max={90} width={62} onSet={v => { turn(it, t.az, v / deg); capture() }} /></Field>
    <Check label='Shadow on the ground' on={!!t.shadow} set={v => { changeSolid(it, { shadow: v }); touch(it); capture() }} />
  </Box>
}
function ModelBox({ it }: { it: GroupItem }) {
  const t = modelOf(it)
  if (!t) return null
  const crystal = isCrystal(t.name)
  const cells = t.cells ?? [1, 1, 1]
  return <Box title={crystal ? 'Crystal' : 'Molecule'}>
    {!crystal && <Field label='Drawn as'><select value={t.repr ?? '3d'} onChange={e => void runAction('repr:' + e.target.value)}>{REPR_MODES.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></Field>}
    {crystal && canStack(t.name) && <Field label='Cells'>{[0, 1, 2].map(i => <Num key={i} label={`Cells along ${'abc'[i]}`} value={cells[i]} min={1} max={6} width={38} onSet={v => { const c = [...cells]; c[i] = Math.round(v); if (changeModel(it, { cells: c })) capture() }} />)}</Field>}
  </Box>
}

function Properties() {
  const sel = useStore(s => s.sel)
  const scene = useStore(s => s.scene)
  useStore(s => s.tick)
  const tool = useStore(s => s.tool)
  if (!sel.length) return <>
    <Box title='Page'>
      <PageSize />
      <div className='pp-xy pp-gap'>
        <Field label='W'><Num label='Page width, mm' value={scene.width / scene.dpi * 25.4} min={1} max={5000} unit='mm' width={76} onSet={v => setPage({ width: Math.round(v / 25.4 * scene.dpi) })} /></Field>
        <Field label='H'><Num label='Page height, mm' value={scene.height / scene.dpi * 25.4} min={1} max={5000} unit='mm' width={76} onSet={v => setPage({ height: Math.round(v / 25.4 * scene.dpi) })} /></Field>
      </div>
      <Check label='Show grid' on={scene.showGrid} set={v => setPage({ showGrid: v })} /><Check label='Snap to grid' on={scene.snap} set={v => setPage({ snap: v })} />
      <Field label='Grid step'><Num label='Grid step, mm' value={scene.gridMm} min={0.1} max={100} unit='mm' width={76} onSet={v => setPage({ gridMm: v })} /></Field>
    </Box>
    <Box title={tool === 'pointer' ? 'Next shapes' : `Next ${(COMMANDS['tool:' + tool]?.text ?? 'object').toLowerCase()}`}>
      <Field label='Line'><LineTools /> <WidthDrop /></Field><Field label='Style'><DashDrop /> <HeadDrop /></Field><Field label='Fill'><FillTools stacked /></Field><Field label='Text'><FontTools /></Field>
    </Box>
  </>
  const one = sel.length === 1 ? sel[0] : null
  const has = (f: (it: Item) => boolean) => sel.some(f)
  const plain = (it: Item) => it.type === 'group' && !it.model && !it.solid && !it.reaction && !it.symbol
  return <>
    <div className='pp-name'>{one ? <><img src={pictureOf(one, scene.dpi)} width={42} height={42} alt='' /><b>{nameOf(one)}</b></> : <b>{sel.length} objects</b>}</div>
    <Place sel={sel} dpi={scene.dpi} />
    {one?.type === 'group' && one.solid ? <SolidBox it={one} /> : null}
    {one?.type === 'group' && one.model ? <ModelBox it={one} /> : null}
    {one?.type === 'group' && one.reaction ? <Box title='Reaction'><button type='button' className='pp-btn' onClick={() => editItem(one)}>Edit reaction…</button></Box> : null}
    {has(it => (it.type !== 'group' && it.type !== 'text' && it.type !== 'image') || plain(it)) && <Box title='Line'><Field label='Line'><LineTools /> <WidthDrop /></Field><Field label='Style'><DashDrop />{has(it => it.type === 'arrow') && <HeadDrop />}</Field></Box>}
    {has(it => (!isLine(it) && it.type !== 'group' && it.type !== 'text' && it.type !== 'image') || plain(it)) && <Box title='Fill'><FillTools stacked />
      {one?.type === 'roundrect' && <Field label='Corners'><Num label='Corner radius, mm' value={(one.radius ?? 0) / scene.dpi * 25.4} min={0} step={0.5} unit='mm' width={76} onSet={v => edit(one, { radius: v / 25.4 * scene.dpi })} /></Field>}</Box>}
    {has(it => it.type === 'text' || hasLabel(it)) && <Box title='Text'>{has(it => it.type === 'text') && <Field label='Colour'><LineTools none={false} /></Field>}<FontTools />
      {one?.type === 'text' && <textarea className='pp-text' key={(one as TextItem).text} defaultValue={one.text} aria-label='Text' rows={2} onBlur={e => { if (e.target.value !== one.text) edit(one, { text: e.target.value }) }} />}</Box>}
    {one && canLabel(one) && one.type !== 'text' && !hasLabel(one) && <Box title='Text'><button type='button' className='pp-btn' onClick={() => editItem(one)}>Write in the shape</button></Box>}
    {one?.type === 'dimension' && <DimensionBox it={one} />}
    {one?.type === 'image' && <Box title='Picture'><p className='ob-note'>{(one as ImageItem)._w} × {(one as ImageItem)._h} px</p><button type='button' className='pp-btn' onClick={() => void runAction('crop')}>Crop</button> <button type='button' className='pp-btn' onClick={() => void runAction('remove_bg')}>Remove background</button></Box>}
  </>
}

function Items() {
  const scene = useStore(s => s.scene)
  useStore(s => s.tick)
  const sel = useStore(s => s.sel)
  const items = vectorItems(scene).slice().reverse()
  if (!items.length) return <p className='ob-note'>The page is empty. Draw something, or take an object from the left.</p>
  return <div className='it-list' role='listbox' aria-label='Items, front first' aria-multiselectable>
    {items.slice(0, 500).map((it, i) => { const r = inkRect(it); const mm = 25.4 / scene.dpi; return (
      <button type='button' role='option' aria-selected={sel.includes(it)} key={i} className={sel.includes(it) ? 'on' : ''} title='Click to pick, double-click to edit'
        onClick={e => { if (e.shiftKey || e.metaKey || e.ctrlKey) select(sel.includes(it) ? sel.filter(x => x !== it) : [...sel, it]); else { setState({ tool: 'pointer', placing: null }); select([it]) } }} onDoubleClick={() => editItem(it)}>
        {items.length <= 150 && <img src={pictureOf(it, scene.dpi)} width={26} height={26} alt='' />}<span>{nameOf(it)}</span><small>{(r.x * mm).toFixed(0)}, {(r.y * mm).toFixed(0)}</small></button>) })}
    {items.length > 500 && <p className='ob-note'>…and {items.length - 500} more behind.</p>}
  </div>
}

export function SidePanel() {
  const tab = useStore(s => s.sideTab)
  return (
    <aside className='panel pp' aria-label={tab === 'items' ? 'Items' : 'Properties'}>
      <header role='tablist'>{(['properties', 'items'] as const).map(t => <button type='button' role='tab' key={t} aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setState({ sideTab: t })}>{t === 'items' ? 'Items' : 'Properties'}</button>)}
        <button type='button' className='panel-x' title='Close the panel' aria-label='Close the panel' onClick={() => setSettings({ propsPanel: false })}>×</button></header>
      <div className='pp-body'>{tab === 'items' ? <Items /> : <Properties />}</div>
    </aside>
  )
}
