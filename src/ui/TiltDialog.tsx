// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Tilt Cells: turn single unit cells of a stacked crystal. The atoms a cell
// shares with its neighbours go with it, so the lattice bends round it.
import { useMemo, useState } from 'react'
import type { GroupItem } from '../core/paint/paintModel.ts'
import type { Atom3 } from '../core/mol/model.ts'
import { changeModel, cleanTilts, modelOf, modelSpecs, molOf, supercell, type Tilts } from '../core/three/models.ts'
import { groupFrom } from '../core/three/solids.ts'
import { capture, touch } from '../app/doc.ts'
import { setState } from '../app/store.ts'
import { Frame } from './AppDialogs.tsx'
import { Num } from './StyleTools.tsx'
import { pictureOf } from './Thumb.tsx'

const close = () => setState({ dialog: null })
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

export function TiltDialog({ item }: { item: GroupItem }) {
  const tag = modelOf(item)!
  const [cells, setCells] = useState(tag.cells ?? [2, 2, 1])
  const [tilts, setTilts] = useState<Tilts>(tag.tilts ?? {})
  const [cell, setCell] = useState([0, 0, 0])
  const [layer, setLayer] = useState(0)
  const key = cell.join()
  const now = tilts[key] ?? [0, 0, 0]
  const tilted = cleanTilts(tilts, cells)
  const url = useMemo(() => {
    const t = { ...tag, cells, tilts: cleanTilts(tilts, cells), box: 400 }
    const mol = molOf(t)
    if (!mol) return ''
    // The cell in hand is shown in gold.
    const mine = new Set(supercell(t.name, cells).members?.get(key) ?? [])
    const atoms = mol.atoms.map((a, i) => (mine.has(i) ? [a[0], a[1], a[2], a[3], '#e6b325'] as unknown as Atom3 : a))
    return pictureOf(groupFrom(modelSpecs(t, { ...mol, atoms }), 400, { x: 200, y: 200 }), 96, 0.03)
  }, [item, cells, tilts, key]) // eslint-disable-line react-hooks/exhaustive-deps
  const setCount = (i: number, v: number) => { const c = [...cells]; c[i] = Math.round(v); setCells(c); setCell(cell.map((n, q) => Math.min(n, c[q] - 1))); setLayer(Math.min(layer, c[2] - 1)) }
  const setTurn = (i: number, v: number) => { const t = [...now]; t[i] = v; setTilts({ ...tilts, [key]: t }) }
  const ok = () => { if (changeModel(item, { cells, tilts: tilted })) { touch(item); capture() } close() }
  return <Frame title='Tilt cells' wide onEnter={ok} buttons={<><button type='button' disabled={!tilted} onClick={() => setTilts({})}>Straighten all</button><span className='kdlg-fill' /><button type='button' className='primary' onClick={ok}>OK</button><button type='button' onClick={close}>Cancel</button></>}>
    <div className='kdlg-cols mol'><div className='tilt-side'>
      <div className='kdlg-row'><span>Cells</span><div>{[0, 1, 2].map(i => <Num key={i} label={`Cells along ${'abc'[i]}`} value={cells[i]} min={1} max={6} width={44} onSet={v => setCount(i, v)} />)}</div></div>
      {cells[2] > 1 && <div className='kdlg-row'><span>Layer</span><div className='kdlg-kinds tilt-layers'>{range(cells[2]).map(k => <button type='button' key={k} className={k === layer ? 'on' : ''} aria-pressed={k === layer} onClick={() => { setLayer(k); setCell([cell[0], cell[1], k]) }}>{k + 1}</button>)}</div></div>}
      <p className='kdlg-note'>Pick a cell. A dot marks the tilted ones.</p>
      <div className='tilt-grid' role='group' aria-label='Cells of this layer' style={{ gridTemplateColumns: `repeat(${cells[0]}, 34px)` }}>
        {range(cells[1]).reverse().map(j => range(cells[0]).map(i => { const k = [i, j, layer].join(); return <button type='button' key={k} aria-label={`Cell ${i + 1}, ${j + 1}, ${layer + 1}${tilted?.[k] ? ', tilted' : ''}`} aria-pressed={k === key} className={k === key ? 'on' : ''} onClick={() => setCell([i, j, layer])}>{tilted?.[k] ? '●' : ''}</button> }))}
      </div>
      {['x', 'y', 'z'].map((a, i) => <div className='kdlg-row' key={a}><span>About {a}</span><div><input type='range' aria-label={`Tilt about ${a}`} min={-45} max={45} step={1} value={now[i]} disabled={cells.every(n => n === 1)} onChange={e => setTurn(i, +e.target.value)} /><Num label={`Tilt about ${a}, degrees`} value={now[i]} min={-180} max={180} unit='°' width={56} onSet={v => setTurn(i, v)} /></div></div>)}
      <p className='kdlg-note'>{cells.every(n => n === 1) ? 'Stack two cells or more first.' : 'The atoms it shares with its neighbours go with it, so the lattice stays joined.'}</p>
    </div><div><div className='kdlg-shot mol tilt'>{url && <img src={url} alt='Preview' />}</div></div></div>
  </Frame>
}
