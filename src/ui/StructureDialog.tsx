// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// A structure file about to go on the page: the molecule or the unit cell,
// how it is drawn and how many cells.
import { useMemo, useState } from 'react'
import { MOST, withoutHydrogens, type Structure } from '../core/mol/files.ts'
import { molecularFormula, REPR_MODES } from '../core/mol/repr.ts'
import { newScene } from '../core/paint/paintModel.ts'
import { placeModel, type ModelTag } from '../core/three/models.ts'
import { placeStructure } from '../app/insert.ts'
import { setState } from '../app/store.ts'
import { Row } from './FigureDialogs.tsx'
import { Frame } from './Frame.tsx'
import { Num } from './StyleTools.tsx'
import { pictureOf } from './Thumb.tsx'

const close = () => setState({ dialog: null })
const KINDS = { molecule: 'Molecule', cell: 'Unit cell', trace: 'Course of the chain' }
const SOLID = ['3d', 'space_filling', 'sticks']

export function StructureDialog({ data }: { data: Structure }) {
  const [at, setAt] = useState(0)
  const kind = data.shapes[at].kind
  const [repr, setRepr] = useState(kind === 'trace' || data.shapes[at].shape.atoms.length > 150 ? 'sticks' : '3d')
  const [h, setH] = useState(true)
  const [cells, setCells] = useState([1, 1, 1])
  const shape = useMemo(() => (h ? data.shapes[at].shape : withoutHydrogens(data.shapes[at].shape)), [data, at, h])
  const n = shape.atoms.length * (kind === 'cell' ? cells[0] * cells[1] * cells[2] : 1)
  const tag = useMemo((): Partial<ModelTag> & { name: string } => ({ name: data.name || 'Structure', atoms: shape.atoms, bonds: shape.bonds, edges: shape.edges, repr: shape.edges && !SOLID.includes(repr) ? '3d' : repr,
    ...(kind === 'cell' ? { cells: cells.some(c => c > 1) ? cells : null } : {}) }), [data, shape, repr, cells, kind])
  const url = useMemo(() => { if (n > MOST * 2) return ''; try { const it = placeModel(newScene(400, 400), { ...tag, box: 380 }, { x: 200, y: 200 }); return it ? pictureOf(it, 96, 0.04) : '' } catch { return '' } }, [tag, n])
  const ok = () => { if (url) { close(); placeStructure(tag) } }
  const pick = (i: number) => { setAt(i); if (data.shapes[i].kind === 'trace') setRepr('sticks') }
  return <Frame title='Structure from a file' wide onEnter={ok} buttons={<><button type='button' className='primary' disabled={!url} onClick={ok}>Place on the page</button><button type='button' onClick={close}>Cancel</button></>}>
    <div className='kdlg-cols mol'><div className='tilt-side'>
      <b translate='no'>{data.name}</b>
      <p className='kdlg-note'><span translate='no'>{kind === 'molecule' && shape.atoms.length < 300 ? molecularFormula(shape.atoms) + ' · ' : ''}</span>{`${n} atoms`}</p>
      {data.shapes.length > 1 && <Row label='Show'><select value={at} onChange={e => pick(Number(e.target.value))}>{data.shapes.map((s, i) => <option key={i} value={i}>{KINDS[s.kind]}</option>)}</select></Row>}
      <Row label='Drawn as'><select autoFocus value={tag.repr} onChange={e => setRepr(e.target.value)}>{REPR_MODES.filter(([id]) => SOLID.includes(id) || (kind === 'molecule' && shape.atoms.length <= 120)).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Row>
      {kind === 'cell' && <Row label='Cells'>{[0, 1, 2].map(i => <Num key={i} label={`Cells along ${'abc'[i]}`} value={cells[i]} min={1} max={6} width={44} onSet={v => setCells(cells.map((c, k) => (k === i ? Math.round(v) : c)))} />)}</Row>}
      {data.shapes[at].shape.atoms.some(a => a[0] === 'H') && <label className='kdlg-check'><input type='checkbox' checked={h} onChange={e => setH(e.target.checked)} /> Hydrogens</label>}
      {data.notes.map(t => <p key={t} className='kdlg-note'>{t}</p>)}
      {!url && <p className='kdlg-note'>Too many atoms to draw: fewer cells, or no hydrogens.</p>}
    </div><div><div className='kdlg-shot mol tilt'>{url && <img src={url} alt='Preview' />}</div></div></div>
  </Frame>
}
