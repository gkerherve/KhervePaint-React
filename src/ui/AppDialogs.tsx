// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The app's own dialogs: drawing size, export, a molecule, a reaction.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { contentRect, newScene, type GroupItem } from '../core/paint/paintModel.ts'
import { sceneToSvg } from '../core/paint/paintRender.ts'
import { specToItem } from '../core/paint/paintOps.ts'
import { buildMolecule, COMPOUNDS } from '../core/mol/chem.ts'
import type { Mol3D } from '../core/mol/model.ts'
import { molecularFormula, REPR_MODES } from '../core/mol/repr.ts'
import { ARROWS, autoBalance, balanceText, newReaction, parseEquation, reactionSpecs, STYLES, toEquation, type Reaction, type Species } from '../core/mol/reaction.ts'
import { fitPage, resizePage } from '../app/doc.ts'
import { exportDrawing, exportRect, type ExportKind } from '../app/file.ts'
import { build, placeReaction, take } from '../app/insert.ts'
import { PRESETS, presetPx } from '../app/page.ts'
import { getState, setSettings, setState, useStore } from '../app/store.ts'
import { BuilderDialog } from './BuilderDialog.tsx'
import { TiltDialog } from './TiltDialog.tsx'
import { Guide } from './Guide.tsx'
import { Num } from './StyleTools.tsx'
import { pictureOf } from './Thumb.tsx'
import './dialogs.css'

const close = () => setState({ dialog: null })

export function Frame({ title, children, buttons, wide = false, onEnter }: { title: string, children: ReactNode, buttons: ReactNode, wide?: boolean, onEnter?: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = box.current; if (el && !el.contains(document.activeElement)) (el.querySelector<HTMLElement>('[autofocus],input,select,button') ?? el).focus() }, [])
  return (
    <div className='dlg-backdrop dim' onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
      <div className={'dlg kdlg' + (wide ? ' wide' : '')} role='dialog' aria-modal='true' aria-label={title} ref={box} tabIndex={-1}
        onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') close(); else if (e.key === 'Enter' && onEnter && !(e.target instanceof HTMLTextAreaElement) && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); onEnter() } }}>
        <div className='dlg-title'>{title}</div>
        <div className='kdlg-body'>{children}</div>
        <div className='dlg-buttons'>{buttons}</div>
      </div>
    </div>
  )
}
const Row = ({ label, children }: { label: string, children: ReactNode }) => <div className='kdlg-row'><span>{label}</span><div>{children}</div></div>

function PageDialog() {
  const s = getState().scene
  const [unit, setUnit] = useState<'mm' | 'in' | 'px'>('mm')
  const [dpi, setDpi] = useState(s.dpi)
  const [w, setW] = useState(s.width)
  const [h, setH] = useState(s.height)
  const [grow, setGrow] = useState(true)
  const k = unit === 'mm' ? dpi / 25.4 : unit === 'in' ? dpi : 1
  const [preset, setPreset] = useState(() => PRESETS.find(p => { const q = presetPx(p); return q.w === s.width && q.h === s.height && p.dpi === s.dpi })?.id ?? '')
  const pick = (id: string) => { setPreset(id); const p = PRESETS.find(x => x.id === id); if (p) { const q = presetPx(p); setDpi(p.dpi); setW(q.w); setH(q.h) } }
  const ok = () => { if (preset) setSettings({ preset }); resizePage(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), dpi, grow); close(); window.dispatchEvent(new Event('kpaint-fit')) }
  const side = 130 / Math.max(w, h)
  return <Frame title='Drawing size' onEnter={ok} buttons={<><button type='button' onClick={() => { fitPage(); close() }}>Fit to drawing</button><span className='kdlg-fill' /><button type='button' className='primary' onClick={ok}>OK</button><button type='button' onClick={close}>Cancel</button></>}>
    <div className='kdlg-cols'><div>
      <Row label='Preset'><select autoFocus value={preset} onChange={e => pick(e.target.value)}><option value=''>Your own size</option>{[...new Set(PRESETS.map(p => p.group))].map(g => <optgroup key={g} label={g}>{PRESETS.filter(p => p.group === g).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>)}</select></Row>
      <Row label='Width'><Num label='Width' value={w / k} min={0.01} width={84} onSet={v => { setW(v * k); setPreset('') }} /> <select aria-label='Unit' value={unit} onChange={e => setUnit(e.target.value as 'mm')}><option>mm</option><option>in</option><option>px</option></select></Row>
      <Row label='Height'><Num label='Height' value={h / k} min={0.01} width={84} onSet={v => { setH(v * k); setPreset('') }} /></Row>
      <Row label='Resolution'><Num label='Resolution' value={dpi} min={36} max={2400} unit='dpi' width={84} onSet={v => { setW(w * v / dpi); setH(h * v / dpi); setDpi(v); setPreset('') }} /></Row>
      <label className='kdlg-check'><input type='checkbox' checked={grow} onChange={e => setGrow(e.target.checked)} /> Scale the drawing to the new page</label>
    </div><div className='kdlg-page'><i style={{ width: w * side, height: h * side }} /><small>{Math.round(w)} × {Math.round(h)} px</small></div></div>
  </Frame>
}

function ExportDialog() {
  const s = getState().scene
  const [kind, setKind] = useState<ExportKind>('png')
  const [dpi, setDpi] = useState(Math.max(300, s.dpi))
  const [clear, setClear] = useState(false)
  const [crop, setCrop] = useState(false)
  const r = exportRect(s, crop)
  const mm = (px: number) => (px / s.dpi * 25.4).toFixed(1)
  const url = useMemo(() => { const k = 300 / Math.max(r.w, r.h); return 'data:image/svg+xml,' + encodeURIComponent(sceneToSvg(s, r, r.w * k, r.h * k, { background: clear && kind !== 'jpg' && kind !== 'pdf' ? null : '#ffffff' })) }, [s, crop, clear, kind]) // eslint-disable-line react-hooks/exhaustive-deps
  const raster = kind === 'png' || kind === 'jpg'
  const [busy, setBusy] = useState(false)
  const go = async () => { setBusy(true); const ok = await exportDrawing({ kind, dpi, transparent: clear, crop }).finally(() => setBusy(false)); if (ok) close() }
  const about: Record<ExportKind, string> = { png: 'A picture with sharp edges: figures, slides, web pages.', jpg: 'A smaller picture without transparency.', pdf: 'A one-page document at the drawing’s real size; lines stay sharp at any zoom.', svg: 'A drawing other programs can edit.' }
  return <Frame title='Export' onEnter={() => void go()} buttons={<><button type='button' className='primary' disabled={busy} onClick={() => void go()}>{busy ? 'Exporting…' : 'Export…'}</button><button type='button' onClick={close}>Cancel</button></>}>
    <div className='kdlg-cols'><div>
      <div className='kdlg-kinds' role='radiogroup' aria-label='Format'>{(['png', 'pdf', 'svg', 'jpg'] as const).map(k => <button type='button' role='radio' aria-checked={kind === k} key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k === 'jpg' ? 'JPEG' : k.toUpperCase()}</button>)}</div>
      <p className='kdlg-note'>{about[kind]}</p>
      {raster && <Row label='Resolution'><select value={dpi} onChange={e => setDpi(+e.target.value)}>{[...new Set([96, 150, 300, 600, 1200, s.dpi])].sort((a, b) => a - b).map(d => <option key={d} value={d}>{d} dpi</option>)}</select></Row>}
      <label className='kdlg-check'><input type='checkbox' checked={crop} onChange={e => setCrop(e.target.checked)} /> Only what is drawn, without the margins</label>
      {(kind === 'png' || kind === 'svg') && <label className='kdlg-check'><input type='checkbox' checked={clear} onChange={e => setClear(e.target.checked)} /> Clear background</label>}
      <p className='kdlg-note'>{mm(r.w)} × {mm(r.h)} mm{raster ? `, ${Math.round(r.w * dpi / s.dpi)} × ${Math.round(r.h * dpi / s.dpi)} px` : ''}</p>
    </div><div className={'kdlg-shot' + (clear ? ' clear' : '')}><img src={url} alt='Preview' /></div></div>
  </Frame>
}

function MoleculeDialog({ smiles }: { smiles: boolean }) {
  const [q, setQ] = useState('')
  const [repr, setRepr] = useState(getState().settings.repr)
  const [picked, setPicked] = useState<string | null>(smiles ? null : 'caffeine')
  const names = useMemo(() => {
    const t = q.trim().toLowerCase()
    const all = [...COMPOUNDS.values()]
    return t ? all.filter(c => c.name.toLowerCase().includes(t) || c.formula.toLowerCase() === t || c.category.toLowerCase().includes(t)).sort((a, b) => Number(!a.name.toLowerCase().startsWith(t)) - Number(!b.name.toLowerCase().startsWith(t)) || a.name.length - b.name.length) : all
  }, [q])
  const made = useMemo((): { mol: Mol3D } | { error: string } | null => { const t = q.trim(); const key = picked ?? (names[0]?.name.toLowerCase() === t.toLowerCase() ? names[0].key : t); return key ? buildMolecule(key) : null }, [q, picked, names])
  const mol = made && 'mol' in made ? made.mol : null
  const url = useMemo(() => { if (!mol) return ''; try { const it = build({ kind: 'molecule', name: mol.label || mol.name, atoms: mol.atoms, bonds: mol.bonds, repr }, newScene(400, 400), { x: 200, y: 200 }); return it ? pictureOf(it, 96, 0.08) : '' } catch { return '' } }, [mol, repr])
  const go = () => { if (!mol) return; setSettings({ repr }); close(); take({ kind: 'molecule', name: mol.label || mol.name || q, atoms: mol.atoms, bonds: mol.bonds, repr }) }
  return <Frame title='Molecule' wide onEnter={go} buttons={<><button type='button' disabled={!mol} onClick={() => mol && setState({ dialog: { kind: 'builder', data: { atoms: mol.atoms, bonds: mol.bonds } } })}>Edit atoms…</button><span className='kdlg-fill' /><button type='button' className='primary' disabled={!mol} onClick={go}>Place on the page</button><button type='button' onClick={close}>Cancel</button></>}>
    <input type='search' autoFocus className='kdlg-big' placeholder='A name (caffeine), a formula (C2H6O) or SMILES (CC(=O)O)' aria-label='Name, formula or SMILES' value={q} spellCheck={false} autoCapitalize='off' autoComplete='off' onChange={e => { setQ(e.target.value); setPicked(null) }} />
    <div className='kdlg-cols mol'><div className='kdlg-list' role='listbox' aria-label='Compounds'>
      {names.map(c => <button type='button' role='option' key={c.key} aria-selected={picked === c.key} className={picked === c.key ? 'on' : ''} onClick={() => setPicked(c.key)} onDoubleClick={go}><span>{c.name}</span><small>{c.formula}</small></button>)}
      {!names.length && <p className='kdlg-note'>Not in the list: read as a formula or SMILES.</p>}
    </div><div>
      <div className='kdlg-shot mol'>{url ? <img src={url} alt={mol?.label ?? 'Molecule'} /> : <p className='kdlg-note'>{made && 'error' in made ? made.error : 'Type or pick a molecule.'}</p>}</div>
      <p className='kdlg-note mid'>{mol ? `${mol.label || mol.name || 'Molecule'}, ${molecularFormula(mol.atoms)}` : ' '}</p>
      <Row label='Draw as'><select value={repr} onChange={e => setRepr(e.target.value)}>{REPR_MODES.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></Row>
    </div></div>
  </Frame>
}

const SAMPLES: [string, string][] = [['Combustion', 'CH4 + O2 -> CO2 + H2O'], ['Esterification', 'acetic acid + ethanol <=>[H2SO4][Δ] ethyl acetate + water'], ['Haber process', 'N2 + H2 <=>[Fe][450 °C, 200 bar] NH3'],
  ['Neutralisation', 'HCl(aq) + NaOH(aq) -> NaCl(aq) + H2O(l)'], ['Redox', 'Fe^2+ + MnO4^- + H^+ -> Fe^3+ + Mn^2+ + H2O'], ['Photosynthesis', 'CO2 + H2O ->[light] glucose + O2']]

function ReactionDialog({ item }: { item: GroupItem | null }) {
  const start = useMemo((): Reaction => (item?.reaction ? structuredClone(item.reaction as Reaction) : newReaction()), [item])
  const [r, setR] = useState(start)
  const [text, setText] = useState(() => (item?.reaction ? toEquation(start) : ''))
  const [why, setWhy] = useState('')
  const [error, setError] = useState('')
  const type = (t: string) => { setText(t); setWhy(''); try { const p = parseEquation(t); setR(o => ({ ...o, ...p, style: o.style, states: o.states, labels: o.labels, unit: o.unit })); setError('') } catch (e) { setError(e instanceof Error ? e.message : String(e)) } }
  const change = (p: Partial<Reaction>, equation = true) => { const n = { ...r, ...p }; setR(n); setWhy(''); if (equation) setText(toEquation(n)) }
  const any = r.reactants.length + r.products.length > 0
  const bal = any ? balanceText(r) : null
  const balance = () => { const n = structuredClone(r); const no = autoBalance(n); setWhy(no ?? ''); if (!no) { setR(n); setText(toEquation(n)) } }
  const url = useMemo(() => {
    if (!any) return ''
    try { const { specs } = reactionSpecs(r, 40); const s = newScene(10, 10); s.items = specs.map(sp => specToItem(sp)).filter(x => x !== null); const b = contentRect(s); const m = 8; const box = { x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m }; return 'data:image/svg+xml,' + encodeURIComponent(sceneToSvg(s, box, box.w * 2, box.h * 2)) } catch { return '' }
  }, [r, any])
  const go = () => { if (any && !error) { close(); placeReaction(r, item) } }
  const list = (key: 'reactants' | 'products', label: string) => <div className='rx-list'><b>{label}</b>
    {r[key].map((sp: Species, i) => <div key={i} className='rx-sp'>
      <input aria-label='Number' value={sp.coef} style={{ width: 38 }} onChange={e => change({ [key]: r[key].map((x, j) => (j === i ? { ...x, coef: e.target.value } : x)) })} />
      <span title={sp.name ?? sp.formula}>{sp.name ?? sp.formula ?? 'Molecule'}</span>
      <select aria-label='State' value={sp.state ?? ''} onChange={e => change({ [key]: r[key].map((x, j) => (j === i ? { ...x, state: e.target.value } : x)) })}>{['', 's', 'l', 'g', 'aq'].map(v => <option key={v} value={v}>{v ? `(${v})` : '—'}</option>)}</select>
      <select aria-label='Drawn as' value={sp.mode ?? ''} onChange={e => change({ [key]: r[key].map((x, j) => (j === i ? { ...x, mode: e.target.value || undefined } : x)) }, false)}><option value=''>As the scheme</option>{STYLES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
    </div>)}</div>
  return <Frame title={item ? 'Edit reaction' : 'Reaction'} wide onEnter={go} buttons={<><button type='button' disabled={!any} onClick={balance}>Balance</button><span className={'rx-bal' + (bal?.ok ? ' ok' : '')}>{why || bal?.text}</span><span className='kdlg-fill' /><button type='button' className='primary' disabled={!any || !!error} onClick={go}>{item ? 'OK' : 'Place on the page'}</button><button type='button' onClick={close}>Cancel</button></>}>
    <input autoFocus className='kdlg-big' placeholder='CH4 + 2 O2 -> CO2 + 2 H2O     (or names: ethanol + acetic acid <=> …)' aria-label='Equation' value={text} spellCheck={false} autoCapitalize='off' autoComplete='off' onChange={e => type(e.target.value)} />
    <div className='rx-samples'>Try: {SAMPLES.map(([n, eq]) => <button type='button' key={n} onClick={() => type(eq)}>{n}</button>)}</div>
    <div className='kdlg-shot rx'>{url && !error ? <img src={url} alt='The scheme' /> : <p className='kdlg-note'>{error || 'Type an equation: names or formulas, with + and ->, <=> or <->. Write conditions as ->[above][below].'}</p>}</div>
    <div className='rx-opts'>
      <label>Drawn as <select value={r.style} onChange={e => change({ style: e.target.value }, false)}>{STYLES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      <label>Arrow <select value={r.arrow} onChange={e => change({ arrow: e.target.value })}>{ARROWS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      <label>Above <input value={r.above} onChange={e => change({ above: e.target.value })} style={{ width: 96 }} /></label><label>Below <input value={r.below} onChange={e => change({ below: e.target.value })} style={{ width: 96 }} /></label>
      <label className='kdlg-check'><input type='checkbox' checked={r.states} onChange={e => change({ states: e.target.checked }, false)} /> States</label><label className='kdlg-check'><input type='checkbox' checked={r.labels} onChange={e => change({ labels: e.target.checked }, false)} /> Names</label>
    </div>
    {any && <div className='rx-lists'>{list('reactants', 'Reactants')}{list('products', 'Products')}</div>}
  </Frame>
}

export function AppDialogs() {
  const d = useStore(s => s.dialog)
  if (!d) return null
  switch (d.kind) {
    case 'page': return <PageDialog />
    case 'export': return <ExportDialog />
    case 'molecule': return <MoleculeDialog smiles={d.data === 'smiles'} />
    case 'reaction': return <ReactionDialog item={(d.data as GroupItem | undefined) ?? null} />
    case 'builder': return <BuilderDialog start={(d.data as GroupItem | undefined) ?? null} />
    case 'tilt': return <TiltDialog item={d.data as GroupItem} />
    case 'guide': return <Guide page={typeof d.data === 'string' ? d.data : undefined} onClose={close} />
  }
  return null
}
