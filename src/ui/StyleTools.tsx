// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The controls that need more than a click: colours, pen width, dashes,
// arrowheads, fills, fonts and the page. In the ribbon and in the
// Properties panel; each acts on what is picked and on what is drawn next.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { alphaF, color, colorArgb, colorName, withAlphaF, type GroupItem } from '../core/paint/paintModel.ts'
import { SOLID_COLORS, changeSolid, solidOf } from '../core/three/solids.ts'
import { capture, scene, selection, setFill, setFont, setHead, setPen } from '../app/doc.ts'
import { resizePage } from '../app/doc.ts'
import { PRESETS, presetPx } from '../app/page.ts'
import { getState, setSettings, useStore } from '../app/store.ts'
import { DASHES, FILL_STYLES, FONT_FAMILIES, HEADS } from '../canvas/editorTools.ts'
import { PenPreview } from '../canvas/paintIcons.tsx'
import './style.css'

export const WIDTHS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4.5, 6]
// Greys, then strong hues and two tints of each: colours that stay apart
// in print, the first row safe for colour-blind readers.
const HUES = ['#0072b2', '#e69f00', '#009e73', '#d55e00', '#cc79a7', '#56b4e9', '#f0e442', '#8a5fbf', '#c0392b', '#7f5a36']
const GREYS = ['#000000', '#1a1a1a', '#404040', '#666666', '#8c8c8c', '#b3b3b3', '#d0d0d0', '#e6e6e6', '#f4f4f4', '#ffffff']
const tint = (h: string, k: number) => { const c = color(h); const f = (v: number) => Math.round(v + (255 - v) * k); return colorName({ ...c, r: f(c.r), g: f(c.g), b: f(c.b) }) }
const shade = (h: string, k: number) => { const c = color(h); return colorName({ ...c, r: Math.round(c.r * k), g: Math.round(c.g * k), b: Math.round(c.b * k) }) }

// A panel under a button, closed by a click elsewhere.
export function Pop({ anchor, onClose, children }: { anchor: DOMRect, onClose: () => void, children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState({ left: anchor.left, top: anchor.bottom + 2 })
  useLayoutEffect(() => {
    const r = box.current!.getBoundingClientRect()
    setAt({ left: Math.max(4, Math.min(anchor.left, innerWidth - r.width - 6)), top: anchor.bottom + r.height + 6 > innerHeight ? Math.max(4, anchor.top - r.height - 2) : anchor.bottom + 2 })
  }, [anchor])
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) onClose() }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    const t = setTimeout(() => window.addEventListener('pointerdown', away, true))
    window.addEventListener('keydown', esc, true)
    return () => { clearTimeout(t); window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', esc, true) }
  }, [onClose])
  return createPortal(<div className='st-pop' ref={box} style={at}>{children}</div>, document.body)
}

export function Drop({ label, title, children, className = '', content }: { label: string, title: string, className?: string, children: (close: () => void) => ReactNode, content: ReactNode }) {
  const [at, setAt] = useState<DOMRect | null>(null)
  return <>
    <button type='button' className={'st-drop ' + className + (at ? ' on' : '')} title={title} aria-label={label} aria-haspopup='true' aria-expanded={!!at}
      onClick={e => setAt(at ? null : e.currentTarget.getBoundingClientRect())}>{content}<svg width='7' height='4' viewBox='0 0 7 4' aria-hidden='true'><path d='M0 0 H7 L3.5 4 Z' fill='currentColor' /></svg></button>
    {at && <Pop anchor={at} onClose={() => setAt(null)}>{children(() => setAt(null))}</Pop>}
  </>
}

const remember = (c: string) => { const { colors } = getState().settings; if (!GREYS.includes(c)) setSettings({ colors: [c, ...colors.filter(x => x !== c)].slice(0, 10) }) }

export function ColorGrid({ value, onPick, none, opacity = true }: { value: string | null, onPick: (c: string | null) => void, none?: string, opacity?: boolean }) {
  const recent = useStore(s => s.settings.colors)
  const c = color(value ?? '#000000')
  const a = value ? alphaF(c) : 1
  const [op, setOp] = useState(Math.round(a * 100))
  const pick = (h: string) => { remember(h); onPick(colorArgb(withAlphaF(color(h), opacity ? Math.max(op, 1) / 100 : 1))) }
  const now = value ? colorName(c) : ''
  const row = (list: string[]) => <div className='st-row'>{list.map((h, i) => <button type='button' key={h + i} className={'st-sw' + (h === now ? ' on' : '')} style={{ background: h }} title={h} aria-label={h} onClick={() => pick(h)} />)}</div>
  return (
    <div className='st-colors'>
      {none && <button type='button' className={'st-none' + (value === null ? ' on' : '')} onClick={() => onPick(null)}>{none}</button>}
      {row(GREYS)}{row(HUES)}{row(HUES.map(h => shade(h, 0.6)))}{row(HUES.map(h => tint(h, 0.45)))}{row(HUES.map(h => tint(h, 0.78)))}
      {recent.length > 0 && <><small>Used lately</small>{row(recent)}</>}
      <div className='st-custom'>
        <label>Other <input type='color' value={now || '#000000'} onChange={e => pick(e.target.value)} /></label>
        <Hex value={now} onPick={pick} />
      </div>
      {opacity && value && <label className='st-op'>Opacity <input type='range' min={1} max={100} value={op} onChange={e => setOp(+e.target.value)}
        onPointerUp={() => onPick(colorArgb(withAlphaF(c, op / 100)))} onKeyUp={() => onPick(colorArgb(withAlphaF(c, op / 100)))} /> <b>{op} %</b></label>}
    </div>
  )
}
function Hex({ value, onPick }: { value: string, onPick: (h: string) => void }) {
  const [t, setT] = useState(value)
  useEffect(() => setT(value), [value])
  const go = () => { const h = t.startsWith('#') ? t : '#' + t; if (/^#[0-9a-f]{6}$/i.test(h)) onPick(h.toLowerCase()); else setT(value) }
  return <input className='st-hex' value={t} aria-label='Hex colour' spellCheck={false} onChange={e => setT(e.target.value)} onBlur={() => { if (t !== value) go() }} onKeyDown={e => { if (e.key === 'Enter') go() }} />
}

export function ColorDrop({ label, value, onPick, none, opacity, text }: { label: string, value: string | null, onPick: (c: string | null) => void, none?: string, opacity?: boolean, text?: string }) {
  const c = value ? color(value) : null
  return <Drop label={label} title={label} content={<><span className={'st-chip' + (c ? '' : ' none')} style={c ? { background: `rgba(${c.r},${c.g},${c.b},${alphaF(c)})` } : undefined} />{text && <span>{text}</span>}</>}>
    {close => <ColorGrid value={value} none={none} opacity={opacity} onPick={v => { onPick(v); if (v === null) close() }} />}
  </Drop>
}

export const ptOf = (px: number, dpi: number) => px * 72 / dpi
const tidy = (v: number) => String(+v.toFixed(2))

// A number that takes effect on Enter, on leaving it or with the arrows.
export function Num({ value, onSet, unit, step = 1, min = -1e6, max = 1e6, label, width = 58 }: { value: number, onSet: (v: number) => void, unit?: string, step?: number, min?: number, max?: number, label: string, width?: number }) {
  const [t, setT] = useState(tidy(value))
  const typing = useRef(false)
  useEffect(() => { if (!typing.current) setT(tidy(value)) }, [value])
  const go = (v: number) => { if (Number.isFinite(v)) { const c = Math.max(min, Math.min(max, v)); setT(tidy(c)); if (Math.abs(c - value) > 1e-4) onSet(c) } else setT(tidy(value)) }
  return <span className='st-num' style={{ width }}><input value={t} aria-label={label} title={label} inputMode='decimal' onFocus={e => { typing.current = true; e.target.select() }} onChange={e => setT(e.target.value)}
    onBlur={() => { typing.current = false; go(parseFloat(t.replace(',', '.'))) }}
    onKeyDown={e => { if (e.key === 'Enter') { typing.current = false; go(parseFloat(t.replace(',', '.'))) } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); go((parseFloat(t.replace(',', '.')) || 0) + (e.key === 'ArrowUp' ? step : -step)) } }} />{unit && <i>{unit}</i>}</span>
}

export function WidthDrop() {
  const pen = useStore(s => s.style.pen)
  const dpi = useStore(s => s.scene.dpi)
  const pt = ptOf(pen.width, dpi)
  return <Drop label='Line width' title='Line width, in points' className='st-width' content={<span>{tidy(pt)} pt</span>}>
    {close => <div className='st-list'>{WIDTHS.map(w => <button type='button' key={w} className={Math.abs(w - pt) < 0.02 ? 'on' : ''} onClick={() => { setPen({ width: w * dpi / 72 }); close() }}><span style={{ width: 40 }}>{w} pt</span><PenPreview width={Math.max(0.6, w * 1.4)} length={90} /></button>)}
      <div className='st-pad'>Other <Num label='Line width in points' value={pt} step={0.25} min={0.05} max={100} unit='pt' onSet={v => setPen({ width: v * dpi / 72 })} width={66} /></div></div>}
  </Drop>
}
export function DashDrop() {
  const dash = useStore(s => s.style.pen.dash ?? 'solid')
  return <Drop label='Line style' title='Solid, dashed or dotted' content={<PenPreview dash={dash} width={1.6} length={40} />}>
    {close => <div className='st-list'>{DASHES.map(([d, n]) => <button type='button' key={d} className={d === dash ? 'on' : ''} onClick={() => { setPen({ dash: d }); close() }}><PenPreview dash={d} width={2} length={70} />{n}</button>)}</div>}
  </Drop>
}
export function HeadDrop() {
  const head = useStore(s => s.style.arrowHead)
  return <Drop label='Arrowhead' title='Arrowhead' content={<PenPreview head={head} width={1.6} length={40} />}>
    {close => <div className='st-list'>{HEADS.map(([d, n]) => <button type='button' key={d} className={d === head ? 'on' : ''} onClick={() => { setHead(d); close() }}><PenPreview head={d} width={1.6} length={70} />{n}</button>)}</div>}
  </Drop>
}
export function LineTools({ none = true }: { none?: boolean }) {
  const pen = useStore(s => s.style.pen)
  return <ColorDrop label='Line colour' text='Line' value={pen.none ? null : pen.color} none={none ? 'No line' : undefined} onPick={c => setPen(c ? { color: c } : { none: true })} />
}
export function FillTools({ stacked = false }: { stacked?: boolean }) {
  const st = useStore(s => s.style)
  const grad = st.fillEnabled && st.fillStyle !== 'solid'
  return <div className={stacked ? 'st-stack' : 'st-two'}>
    <div className='st-line'><ColorDrop label='Fill colour' text='Fill' value={st.fillEnabled ? st.fillColor : null} none='No fill' onPick={c => (c ? setFill({ fillColor: c }) : setFill({ fillEnabled: false }))} />
      {grad && <ColorDrop label={st.fillStyle === 'sun' ? 'Body colour' : 'Second colour'} value={st.fillColor2} onPick={c => { if (c) setFill({ fillColor2: c }) }} />}</div>
    <div className='st-line'><Drop label='Fill style' title='Plain colour or a gradient' content={<><FillSample kind={st.fillEnabled ? st.fillStyle : 'solid'} a={colorName(color(st.fillColor))} b={colorName(color(st.fillColor2))} /><span>{({ solid: 'Plain', linear: 'Linear', radial: 'Radial', sun: 'Sphere' } as Record<string, string>)[st.fillStyle]}</span></>}>
      {close => <div className='st-list'>{FILL_STYLES.map(([k, n]) => <button type='button' key={k} className={st.fillStyle === k ? 'on' : ''} onClick={() => { setFill({ fillStyle: k }); close() }}><FillSample kind={k} a={colorName(color(st.fillColor))} b={colorName(color(st.fillColor2))} />{n}</button>)}</div>}
    </Drop>
      {st.fillEnabled && st.fillStyle === 'linear' && <Num label='Angle of the gradient' value={st.fillAngle} unit='°' step={15} width={48} onSet={v => setFill({ fillAngle: v })} />}</div>
  </div>
}
function FillSample({ kind, a, b }: { kind: string, a: string, b: string }) {
  const bg = kind === 'linear' ? `linear-gradient(90deg, ${a}, ${b})` : kind === 'radial' ? `radial-gradient(${a}, ${b})` : kind === 'sun' ? `radial-gradient(circle at 35% 30%, ${b}, ${a} 75%)` : a
  return <span className='st-chip' style={{ background: bg, borderRadius: kind === 'sun' ? '50%' : 3 }} />
}
export function FontTools() {
  const st = useStore(s => s.style)
  const dpi = useStore(s => s.scene.dpi)
  const toggle = (k: 'bold' | 'italic') => setFont({ [k]: !st[k] })
  return <div className='st-two'>
    <div className='st-line'>
      <select value={st.family} aria-label='Font' title='Font' onChange={e => setFont({ family: e.target.value })} style={{ width: 118 }}>{[...new Set([st.family, ...FONT_FAMILIES])].map(f => <option key={f}>{f}</option>)}</select>
      <Num label='Text size in points' value={ptOf(st.size, dpi)} min={1} max={400} unit='pt' onSet={v => setFont({ size: v * dpi / 72 })} width={54} />
    </div>
    <div className='st-line'>
      <button type='button' className={'st-tog' + (st.bold ? ' on' : '')} title='Bold' aria-pressed={st.bold} onClick={() => toggle('bold')}><b>B</b></button>
      <button type='button' className={'st-tog' + (st.italic ? ' on' : '')} title='Italic' aria-pressed={st.italic} onClick={() => toggle('italic')}><i>I</i></button>
      <button type='button' className='st-tog' title='Smaller' onClick={() => setFont({ size: Math.max(1, ptOf(st.size, dpi) - 1) * dpi / 72 })}>A−</button>
      <button type='button' className='st-tog' title='Larger' onClick={() => setFont({ size: (ptOf(st.size, dpi) + 1) * dpi / 72 })}>A+</button>
    </div>
  </div>
}
export function SolidColor() {
  const def = useStore(s => s.settings.solidColor)
  const sel = useStore(s => s.sel)
  const now = (sel.length === 1 && solidOf(sel[0])?.color) || def
  return <Drop label='Colour of solids' title='Colour of the picked solids, and of new ones' className='st-solid' content={<><span className='st-chip big' style={{ background: now }} /><span>Colour</span></>}>
    {() => <><div className='st-row st-named'>{SOLID_COLORS.map(([n, h]) => <button type='button' key={h} className={'st-sw' + (h === now ? ' on' : '')} style={{ background: h }} title={n} aria-label={n} onClick={() => recolor(h)} />)}</div><ColorGrid value={now} opacity={false} onPick={c => { if (c) recolor(colorName(color(c))) }} /></>}
  </Drop>
}
function recolor(h: string): void {
  setSettings({ solidColor: h })
  const items = selection().filter((it): it is GroupItem => !!solidOf(it))
  for (const it of items) changeSolid(it, { color: h })
  if (items.length) capture()
}
export function PageSize() {
  const s = useStore(st => st.scene)
  useStore(st => st.tick)
  const mm = (px: number) => +(px / s.dpi * 25.4).toFixed(1)
  const now = PRESETS.find(p => { const q = presetPx(p); return Math.abs(q.w - s.width) < 2 && Math.abs(q.h - s.height) < 2 && p.dpi === s.dpi })
  return <div className='st-two'>
    <select aria-label='Drawing size' title='Drawing size' style={{ width: 190 }} value={now?.id ?? ''} onChange={e => { const p = PRESETS.find(x => x.id === e.target.value); if (p) { const q = presetPx(p); setSettings({ preset: p.id }); resizePage(q.w, q.h, p.dpi, Math.abs(p.dpi - scene().dpi) > 1) } }}>
      {!now && <option value=''>Your own size</option>}
      {[...new Set(PRESETS.map(p => p.group))].map(g => <optgroup key={g} label={g}>{PRESETS.filter(p => p.group === g).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>)}
    </select>
    <span className='st-note'>{mm(s.width)} × {mm(s.height)} mm · {s.dpi} dpi</span>
  </div>
}

export function StyleWidget({ kind }: { kind: 'line' | 'fill' | 'font' | 'solidcolor' | 'pagesize' }) {
  const arrow = useStore(s => s.tool === 'arrow' || (s.sel.length > 0 && s.sel.some(i => i.type === 'arrow')))
  if (kind === 'fill') return <FillTools />
  if (kind === 'font') return <FontTools />
  if (kind === 'solidcolor') return <SolidColor />
  if (kind === 'pagesize') return <PageSize />
  return <div className='st-two'><div className='st-line'><LineTools /><WidthDrop /></div><div className='st-line'><DashDrop />{arrow ? <HeadDrop /> : null}</div></div>
}
