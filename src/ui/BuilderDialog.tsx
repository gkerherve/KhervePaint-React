// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The molecule builder: a molecule in 3D, made atom by atom. Click an atom,
// then an element to bond to it; drag an atom to move it and the empty space
// to turn the molecule.
import { useMemo, useRef, useState } from 'react'
import type { GroupItem } from '../core/paint/paintModel.ts'
import { addAtom, bondOf, type Build, deleteAtom, dropHydrogens, type Edit, EditError, fillHydrogens, moveAtom, setBond, setElement, tidy } from '../core/mol/build.ts'
import { color, isElement, luma, PALETTE, radius } from '../core/mol/elements.ts'
import { type Atom3, DEFAULT_AZ, DEFAULT_EL, emptyMol, molSpecs, orbit, project, STANDARD_VIEWS, type V3 } from '../core/mol/model.ts'
import { molecularFormula } from '../core/mol/repr.ts'
import { changeModel, modelOf, molOf } from '../core/three/models.ts'
import { capture, touch } from '../app/doc.ts'
import { take } from '../app/insert.ts'
import { setState } from '../app/store.ts'
import { Frame } from './AppDialogs.tsx'

const close = () => setState({ dialog: null })
const [W, H] = [440, 380]
const SPREAD = 1.6
type Start = GroupItem | (Build & { name?: string }) | null
interface Look { az: number, el: number, scale: number, middle: V3 }

const middleOf = (atoms: Atom3[]): V3 => [1, 2, 3].map(k => atoms.reduce((s, a) => s + Number(a[k]), 0) / (atoms.length || 1)) as V3
function fitted(m: Build): { scale: number, middle: V3 } {
  const middle = middleOf(m.atoms)
  const reach = Math.max(1.6, ...m.atoms.map(a => Math.hypot(a[1] - middle[0], a[2] - middle[1], a[3] - middle[2]) * SPREAD + radius(a[0])))
  return { scale: Math.min(W, H) / 2.15 / reach, middle }
}

export function BuilderDialog({ start }: { start: Start }) {
  const item = start && 'type' in start ? start : null
  const first = useMemo(() => {
    const t = modelOf(item)
    const mol = t && molOf(t)
    const m: Build = mol ? { atoms: mol.atoms, bonds: mol.bonds } : start && 'atoms' in start && !item ? { atoms: (start as Build).atoms, bonds: (start as Build).bonds } : addAtom({ atoms: [], bonds: [] }, null, 'C')
    return { m, az: t?.az ?? DEFAULT_AZ, el: t?.el ?? DEFAULT_EL }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [past, setPast] = useState<Build[]>([])
  const [future, setFuture] = useState<Build[]>([])
  const [m, setM] = useState<Build>(first.m)
  const [look, setLook] = useState<Look>({ az: first.az, el: first.el, ...fitted(first.m) })
  const [pick, setPick] = useState<number[]>(() => (first.m.atoms.length ? [0] : []))
  const [order, setOrder] = useState(1)
  const [mode, setMode] = useState<'add' | 'change'>('add')
  const [hs, setHs] = useState(() => !item || first.m.atoms.some(a => a[0] === 'H'))
  const [why, setWhy] = useState('')
  const [other, setOther] = useState('')
  const drag = useRef<{ x: number, y: number, atom: number, moved: boolean, before: Build, more: boolean } | null>(null)
  const svg = useRef<SVGSVGElement>(null)

  const put = (next: Build, at: number[] = []) => { setPast([...past, m]); setFuture([]); setM(next); setPick(at); setWhy(''); setLook(l => ({ ...l, ...fitted(next) })) }
  const run = (f: () => Edit) => { try { const r = f(); put({ atoms: r.atoms, bonds: r.bonds }, r.at === undefined || r.at < 0 ? [] : [r.at]) } catch (e) { if (!(e instanceof EditError)) throw e; setWhy(e.message) } }
  const step = (from: Build[], setFrom: (b: Build[]) => void, to: Build[], setTo: (b: Build[]) => void) => { const b = from.at(-1); if (!b) return; setFrom(from.slice(0, -1)); setTo([...to, m]); setM(b); setPick([]); setWhy(''); setLook(l => ({ ...l, ...fitted(b) })) }
  const undo = () => step(past, setPast, future, setFuture)
  const redo = () => step(future, setFuture, past, setPast)
  const one = pick.length === 1 ? pick[0] : null
  const element = (el: string) => run(() => (mode === 'change' && one !== null ? setElement(m, one, el, hs) : addAtom(m, one, el, order, hs)))
  const bond = (o: number) => { setOrder(o || 1); if (pick.length === 2) run(() => ({ ...setBond(m, pick[0], pick[1], o, hs) })) }
  const erase = () => { if (pick.length === 1) run(() => deleteAtom(m, pick[0], hs)); else if (pick.length === 2 && bondOf(m, pick[0], pick[1])) bond(0) }
  const empty = !m.atoms.length
  const formula = empty ? '' : molecularFormula(m.atoms)

  const ok = () => {
    if (empty) return
    const tag = modelOf(item)
    if (item && tag) {
      const same = molecularFormula(first.m.atoms) === formula && m.bonds.length === first.m.bonds.length
      if (changeModel(item, { atoms: m.atoms, bonds: m.bonds, az: look.az, el: look.el, ...(same ? {} : { name: formula }) })) {
        if (!same) item.symbol = `molecules:${formula}`
        touch(item)
        capture()
      }
      close()
    } else {
      close()
      take({ kind: 'molecule', name: formula, atoms: m.atoms, bonds: m.bonds, az: look.az, el: look.el })
    }
  }

  // The atoms spread about a middle that stays put while one is dragged.
  const specs = useMemo(() => {
    const c = look.middle
    const atoms = m.atoms.map(a => [a[0], ...[1, 2, 3].map(k => c[k - 1] + (Number(a[k]) - c[k - 1]) * SPREAD)] as unknown as Atom3)
    return molSpecs({ ...emptyMol(), atoms, bonds: m.bonds, bond: 1, az: look.az, el: look.el }, W, H, { labels: true, scale: look.scale, about: project(...c, look.az, look.el) })
  }, [m, look])
  const down = (e: React.PointerEvent, atom: number) => {
    if (e.button) return
    e.stopPropagation()
    svg.current?.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, atom, moved: false, before: m, more: e.shiftKey || e.metaKey || e.ctrlKey }
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y]
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    d.moved = true
    d.x = e.clientX
    d.y = e.clientY
    if (d.atom < 0) { setLook(l => { const [az, el] = orbit(l.az, l.el, dx, dy); return { ...l, az, el } }); return }
    // Screen → space: right and down as the view has them.
    const k = 1 / (look.scale * SPREAD)
    const [ca, sa, ce, se] = [Math.cos(look.az), Math.sin(look.az), Math.cos(look.el), Math.sin(look.el)]
    const by: V3 = [k * (dx * ca + dy * sa * se), k * (-dx * sa + dy * ca * se), -k * dy * ce]
    setM(b => moveAtom(b, d.atom, by))
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.moved) { if (d.atom >= 0) { setPast([...past, d.before]); setFuture([]); setPick([d.atom]) } return }
    setWhy('')
    if (d.atom < 0) setPick([])
    else if (d.more && pick.length) setPick(pick.includes(d.atom) ? pick.filter(i => i !== d.atom) : [pick[0], d.atom])
    else setPick([d.atom])
  }
  const pickBond = (e: React.PointerEvent, i: number) => { e.stopPropagation(); setWhy(''); setPick([m.bonds[i][0], m.bonds[i][1]]) }
  const two = pick.length === 2 ? bondOf(m, pick[0], pick[1]) : -1
  const status = why || (empty ? 'Click an element to start.' : one !== null ? `${m.atoms[one][0]} is picked. ${mode === 'add' ? 'Click an element to bond it here.' : 'Click an element to change it.'}`
    : two > 0 ? 'A bond is picked. Choose single, double or triple.' : two === 0 ? 'Two atoms are picked. Choose a bond to join them.' : 'Click an atom. Hold Shift for a second one.')

  return <Frame title='Molecule builder' wide onEnter={ok} buttons={<><button type='button' disabled={!past.length} onClick={undo}>Undo</button><button type='button' disabled={!future.length} onClick={redo}>Redo</button><span className='kdlg-fill' /><button type='button' className='primary' disabled={empty} onClick={ok}>{item ? 'OK' : 'Place on the page'}</button><button type='button' onClick={close}>Cancel</button></>}>
    <div className='kdlg-cols mol mb' onKeyDown={e => {
      if (e.target instanceof HTMLInputElement && e.target.type === 'text') return
      const key = e.key.toLowerCase()
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); erase() }
      else if ((e.metaKey || e.ctrlKey) && key === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() }
      else if ((e.metaKey || e.ctrlKey) && key === 'y') { e.preventDefault(); redo() }
      else if (!e.metaKey && !e.ctrlKey && !e.altKey) { const el = PALETTE.find(p => p.toLowerCase() === key); if (el) { e.preventDefault(); element(el) } else if ('123'.includes(key)) bond(+key) }
    }}>
      <div className='mb-side'>
        <div className='kdlg-kinds' role='radiogroup' aria-label='What an element does'>{(['add', 'change'] as const).map(v => <button type='button' key={v} role='radio' aria-checked={mode === v} className={mode === v ? 'on' : ''} onClick={() => setMode(v)}>{v === 'add' ? 'Add atom' : 'Change atom'}</button>)}</div>
        <div className='mb-els' role='group' aria-label='Elements'>{PALETTE.map(el => <button type='button' key={el} style={{ background: color(el), color: luma(color(el)) > 0.6 ? '#161616' : '#fff' }} onClick={() => element(el)}>{el}</button>)}</div>
        <div className='kdlg-row'><span>Other</span><div><input type='text' className='mb-other' aria-label='Other element' placeholder='Si, Fe…' value={other} maxLength={2} spellCheck={false} onChange={e => setOther(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const el = other.charAt(0).toUpperCase() + other.slice(1).toLowerCase(); if (isElement(el)) element(el); else setWhy(`“${other}” is not an element.`) } }} /></div></div>
        <div className='kdlg-kinds' role='group' aria-label='Bond'>{[[1, 'Single'], [2, 'Double'], [3, 'Triple']].map(([o, n]) => <button type='button' key={o} aria-pressed={(two > 0 ? two : order) === o} className={(two > 0 ? two : order) === o ? 'on' : ''} onClick={() => bond(Number(o))}>{n}</button>)}</div>
        <label className='kdlg-check'><input type='checkbox' checked={hs} onChange={e => { setHs(e.target.checked); put(e.target.checked ? fillHydrogens(m) : dropHydrogens(m)) }} /> Fill with hydrogens</label>
        <div className='kdlg-kinds'><button type='button' disabled={!pick.length || two === 0} onClick={erase}>Delete</button><button type='button' disabled={m.atoms.length < 2} title='Natural bond lengths and angles' onClick={() => put(tidy(m), pick)}>Tidy</button></div>
        <div className='kdlg-row'><span>View from</span><div><select aria-label='View from' value='' onChange={e => { const v = STANDARD_VIEWS.find(x => x[0] === e.target.value); if (v) setLook(l => ({ ...l, az: v[2], el: v[3] })) }}><option value=''>Choose…</option>{STANDARD_VIEWS.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></div></div>
      </div>
      <div className='mb-main'>
        <svg ref={svg} className='mb-view' viewBox={`0 0 ${W} ${H}`} width={W} height={H} role='img' aria-label={`Molecule in 3D, ${formula || 'empty'}`} onPointerDown={e => down(e, -1)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onWheel={e => { const k = Math.exp(-e.deltaY * 0.002); setLook(l => ({ ...l, scale: Math.max(8, Math.min(400, l.scale * k)) })) }}>
          <defs>{[...new Set(specs.flatMap(s => (s.shape === 'circle' ? [s.rim + s.hi] : [])))].map(k => <radialGradient key={k} id={`mb${k.replaceAll('#', '')}`} cx='.35' cy='.3' r='.75'><stop offset='0' stopColor={k.slice(7)} /><stop offset='1' stopColor={k.slice(0, 7)} /></radialGradient>)}</defs>
          {specs.map((s, i) => {
            if (s.shape === 'line') return <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} strokeLinecap='round' strokeWidth={s.width} stroke={pick.length === 2 && s.bond !== undefined && m.bonds[s.bond]?.slice(0, 2).every(a => pick.includes(a)) ? '#d9a400' : s.stroke} onPointerDown={e => { if (s.bond !== undefined) pickBond(e, s.bond) }} />
            if (s.shape === 'circle') return <g key={i} data-atom={s.atom} onPointerDown={e => down(e, s.atom)}>{pick.includes(s.atom) && <circle cx={s.x + s.w / 2} cy={s.y + s.h / 2} r={s.w / 2 + 4} fill='#ffd23f' stroke='#a87900' />}<circle cx={s.x + s.w / 2} cy={s.y + s.h / 2} r={s.w / 2} fill={`url(#mb${(s.rim + s.hi).replaceAll('#', '')})`} stroke={s.stroke} strokeWidth={s.width} /></g>
            if (s.shape === 'text') return <text key={i} x={s.x} y={s.y} fontSize={s.size} fontWeight='bold' fill={s.stroke} textAnchor='middle' dominantBaseline='central' pointerEvents='none'>{s.text}</text>
            return null
          })}
        </svg>
        <p className={'kdlg-note mid' + (why ? ' mb-why' : '')} role='status'>{status}</p>
        <p className='kdlg-note mid'>{formula || ' '}</p>
      </div>
    </div>
  </Frame>
}
