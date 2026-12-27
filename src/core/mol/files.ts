// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Structure files: MOL and SDF (V2000, V3000), XYZ, PDB, CIF and mmCIF →
// atoms in ångström and their bonds; a crystal as its unit cell with the
// lattice edges, and as the molecule alone when it is made of molecules.
import { covalentRadius, isElement, NUMBERS } from './elements.ts'
import { sketchModel } from './chem.ts'
import type { Atom3, Bond, Edge, V3 } from './model.ts'

export interface Shape { atoms: Atom3[]; bonds: Bond[]; edges: Edge[] | null }
export interface Structure {
  name: string
  // What the file can be drawn as; the first is the usual one.
  shapes: { kind: 'molecule' | 'cell' | 'trace', shape: Shape }[]
  notes: string[]
}
export class FileError extends Error {}
export const STRUCTURE = /\.(cif|mmcif|mcif|mol|sdf|sd|xyz|pdb|ent)$/i
// More circles than this are slow to draw and tell nothing.
export const MOST = 1200

const NONMETAL = new Set('H He B C N O F Ne Si P S Cl Ar Ge As Se Br Kr Te I Xe At Rn'.split(' '))
const element = (raw: string): string => {
  const letters = raw.replace(/[^A-Za-z]/g, '')
  const two = letters.slice(0, 1).toUpperCase() + letters.slice(1, 2).toLowerCase()
  if (two === 'D' || two === 'T') return 'H'
  return isElement(two) ? two : isElement(two[0] ?? '') ? two[0] : ''
}
const num = (s: string | undefined): number => parseFloat((s ?? '').replace(/\(.*$/, ''))

// ── bonds from distances ──
const reach = (a: string, b: string) => (a === 'H' && b === 'H') || (!NONMETAL.has(a) && !NONMETAL.has(b)) ? 0 : covalentRadius(a) + covalentRadius(b) + (a === 'H' || b === 'H' ? 0.25 : 0.4)
export function findBonds(atoms: Atom3[]): Bond[] {
  const out: Bond[] = []
  const size = 3.6
  const grid = new Map<string, number[]>()
  const box = (v: number) => Math.floor(v / size)
  atoms.forEach((a, i) => { const k = `${box(a[1])},${box(a[2])},${box(a[3])}`; const l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]) })
  atoms.forEach((a, i) => {
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const j of grid.get(`${box(a[1]) + x},${box(a[2]) + y},${box(a[3]) + z}`) ?? []) {
      if (j <= i) continue
      const b = atoms[j]
      const d = Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3])
      if (d > 0.5 && d < reach(a[0], b[0])) out.push([i, j, 1])
    }
  })
  return out
}
// Double and triple bonds from what each atom lacks, when the hydrogens
// are there to say it.
const WANT: Record<string, number> = { C: 4, N: 3, O: 2, S: 2, P: 3 }
export function findOrders(atoms: Atom3[], bonds: Bond[], among: Set<number> | null = null): Bond[] {
  const out = bonds.map(b => [...b] as Bond)
  if (!among && !atoms.some(a => a[0] === 'H')) return out
  for (let pass = 0; pass < 2; pass++) {
    const sum = atoms.map(() => 0)
    for (const [a, b, o] of out) { sum[a] += o; sum[b] += o }
    const lacks = (i: number) => (!among || among.has(i)) && (WANT[atoms[i][0]] ?? 0) - sum[i] > 0
    const near = atoms.map((): { to: number, k: number }[] => [])
    out.forEach(([a, b], k) => { if (lacks(a) && lacks(b) && (!among || bonds[k][2] === 1)) { near[a].push({ to: b, k }); near[b].push({ to: a, k }) } })
    const mate = new Map<number, number>()
    // Ends first, then a longer way round for the ones left alone.
    const order = near.map((_, i) => i).filter(i => near[i].length).sort((a, b) => near[a].length - near[b].length)
    for (const i of order) if (!mate.has(i)) { const free = near[i].filter(n => !mate.has(n.to)).sort((p, q) => near[p.to].length - near[q.to].length)[0]; if (free) { mate.set(i, free.to); mate.set(free.to, i) } }
    for (const i of order) if (!mate.has(i)) {
      const seen = new Set([i])
      const go = (v: number): boolean => near[v].some(({ to }) => {
        if (seen.has(to)) return false
        seen.add(to)
        const m = mate.get(to)
        if (m === undefined || (!seen.has(m) && (seen.add(m), go(m)))) { mate.set(v, to); mate.set(to, v); return true }
        return false
      })
      go(i)
    }
    let any = false
    for (const [i, list] of near.entries()) for (const { to, k } of list) if (to > i && mate.get(i) === to) { out[k][2]++; any = true }
    if (!any || among) break
  }
  return out
}

// ── one structure from a text ──
export function readStructure(name: string, text: string): Structure {
  const kind = /\.([a-z]+)$/i.exec(name)?.[1].toLowerCase() ?? ''
  const plain = name.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')
  const s = kind === 'xyz' ? readXyz(text) : kind === 'pdb' || kind === 'ent' ? readPdb(text) : /cif$/.test(kind) ? readCif(text) : readMol(text)
  const shapes = s.shapes.filter(q => q.shape.atoms.length)
  if (!shapes.length) throw new FileError('No atoms were found in it.')
  const small = shapes.map(q => lighten(q, s.notes)).filter(q => q.shape.atoms.length <= MOST)
  if (!small.length) throw new FileError(`It has ${shapes[0].shape.atoms.length} atoms; kPaint draws up to ${MOST}.`)
  return { ...s, name: s.name || plain, shapes: small }
}
function lighten(q: Structure['shapes'][0], notes: string[]): Structure['shapes'][0] {
  if (q.shape.atoms.length <= MOST || !q.shape.atoms.some(a => a[0] === 'H')) return q
  const shape = withoutHydrogens(q.shape)
  if (shape.atoms.length <= MOST) notes.push('Its hydrogens are left out: there are too many atoms.')
  return { ...q, shape }
}
export function withoutHydrogens(s: Shape): Shape {
  const to = new Map<number, number>()
  const atoms = s.atoms.filter((a, i) => { if (a[0] === 'H') return false; to.set(i, to.size); return true })
  return { ...s, atoms, bonds: s.bonds.filter(b => to.has(b[0]) && to.has(b[1])).map(b => [to.get(b[0])!, to.get(b[1])!, b[2]]) }
}
const molecule = (atoms: Atom3[], bonds: Bond[]) => ({ kind: 'molecule' as const, shape: { atoms, bonds, edges: null } })

function readXyz(text: string): Structure {
  const lines = text.split(/\r\n|\r|\n/)
  const n = parseInt(lines[0])
  const title = Number.isFinite(n) && /^\s*\d+\s*$/.test(lines[0]) ? (lines[1] ?? '').trim() : ''
  const rows = title || Number.isFinite(n) ? lines.slice(2, 2 + n) : lines
  const atoms: Atom3[] = []
  for (const l of rows) {
    const [e, x, y, z] = l.trim().split(/[\s,]+/)
    const el = /^\d+$/.test(e ?? '') ? [...NUMBERS].find(p => p[1] === +e)?.[0] ?? '' : element(e ?? '')
    if (el && [x, y, z].every(v => Number.isFinite(num(v)))) atoms.push([el, num(x), num(y), num(z)])
  }
  return { name: /^[\w .,()+-]{2,40}$/.test(title) ? title : '', shapes: [molecule(atoms, findOrders(atoms, findBonds(atoms)))], notes: [] }
}

function readMol(text: string): Structure {
  const lines = text.split(/\r\n|\r|\n/)
  const atoms: Atom3[] = [], bonds: Bond[] = []
  const at = lines.findIndex(l => /V[23]000\s*$/.test(l))
  if (at < 0) throw new FileError('It is not a MOL file.')
  if (/V3000/.test(lines[at])) {
    const ids = new Map<string, number>()
    let part = ''
    for (const l of lines.slice(at + 1).join('\n').replace(/-\nM {2}V30 /g, '').split('\n')) {
      const w = l.replace(/^M {2}V30 /, '').trim().split(/\s+/)
      if (w[0] === 'BEGIN' || w[0] === 'END') { if (w[0] === 'END' && w[1] === 'CTAB') break; part = w[0] === 'BEGIN' ? w[1] : ''; continue }
      if (part === 'ATOM') { const el = element(w[1]); if (el) { ids.set(w[0], atoms.length); atoms.push([el, num(w[2]), num(w[3]), num(w[4])]) } }
      if (part === 'BOND' && ids.has(w[2]) && ids.has(w[3])) bonds.push([ids.get(w[2])!, ids.get(w[3])!, +w[1]])
    }
  } else {
    const [na, nb] = [parseInt(lines[at].slice(0, 3)), parseInt(lines[at].slice(3, 6))]
    const ids: number[] = []
    for (const l of lines.slice(at + 1, at + 1 + na)) {
      const el = element(l.slice(31, 34))
      ids.push(el ? atoms.length : -1)
      if (el) atoms.push([el, num(l.slice(0, 10)), num(l.slice(10, 20)), num(l.slice(20, 30))])
    }
    for (const l of lines.slice(at + 1 + na, at + 1 + na + nb)) {
      const [a, b, o] = [0, 3, 6].map(i => parseInt(l.slice(i, i + 3)))
      if ((ids[a - 1] ?? -1) >= 0 && (ids[b - 1] ?? -1) >= 0) bonds.push([ids[a - 1], ids[b - 1], o])
    }
  }
  // Aromatic bonds are written 4: every other one is drawn double.
  const ring = new Set(bonds.filter(b => b[2] === 4).flatMap(b => [b[0], b[1]]))
  let all: Bond[] = bonds.map(([a, b, o]) => [a, b, o >= 1 && o <= 3 ? o : 1])
  if (ring.size) {
    const inRing = bonds.map((b, i) => (b[2] === 4 ? i : -1)).filter(i => i >= 0)
    const done = findOrders(atoms, inRing.map(i => all[i]), ring)
    inRing.forEach((i, k) => { all[i] = done[k] })
  }
  const notes: string[] = []
  let out = atoms
  // A flat drawing from a chemistry editor is given a shape in space.
  if (atoms.length > 2 && atoms.every(a => Math.abs(a[3]) < 1e-6) && atoms.length <= 200) {
    try { const m = sketchModel({ atoms: atoms.map(a => [a[0], a[1], a[2]]), bonds: all }); out = m.atoms; all = m.bonds; notes.push('The file is a flat drawing; its shape in space was worked out.') } catch { /* flat, then */ }
  }
  const title = lines[0].trim()
  return { name: /^[\w .,()+-]{2,40}$/.test(title) ? title : '', shapes: [molecule(out, all)], notes }
}

const CHAINS = ['#4f8ecb', '#e08a3c', '#5aa66a', '#c65b7c', '#8a6fc0', '#b59b35', '#4fb0a8', '#9a6a4f']
interface PAtom { el: string; p: V3; name: string; res: string; chain: string; water: boolean; het: boolean; id: string }
function fromProtein(list: PAtom[], links: [string, string][], name: string): Structure {
  const notes: string[] = []
  const dry = list.filter(a => !a.water)
  if (dry.length && dry.length < list.length) notes.push('The water is left out.')
  const use = dry.length ? dry : list
  const atoms = use.map((a): Atom3 => [a.el, ...a.p])
  const shapes: Structure['shapes'] = []
  const ca = use.filter(a => a.name === 'CA' && !a.het)
  if (atoms.length <= MOST * 3) {
    let bonds = findBonds(atoms)
    const ids = new Map(use.map((a, i) => [a.id, i]))
    const has = new Set(bonds.map(b => b[0] + ',' + b[1]))
    for (const [p, q] of links) { const [i, j] = [ids.get(p), ids.get(q)]; if (i === undefined || j === undefined || i === j) continue; const k: Bond = [Math.min(i, j), Math.max(i, j), 1]; if (!has.has(k[0] + ',' + k[1])) { has.add(k[0] + ',' + k[1]); bonds.push(k) } }
    bonds = findOrders(atoms, bonds)
    shapes.push(molecule(atoms, bonds))
  }
  if (ca.length > 9) {
    // The course of the chain, a ball for each residue.
    const chains = [...new Set(ca.map(a => a.chain))]
    const trace = ca.map((a): Atom3 => ['C', ...a.p, CHAINS[chains.indexOf(a.chain) % CHAINS.length]])
    const bonds: Bond[] = []
    for (let i = 1; i < ca.length; i++) if (ca[i].chain === ca[i - 1].chain && Math.hypot(...ca[i].p.map((v, k) => v - ca[i - 1].p[k])) < 4.3) bonds.push([i - 1, i, 1])
    const t = { kind: 'trace' as const, shape: { atoms: trace, bonds, edges: null } }
    if (atoms.length > 300) shapes.unshift(t); else shapes.push(t)
  }
  return { name, shapes, notes }
}
const WATER = /^(HOH|WAT|DOD|H2O|TIP3?|SOL)$/
function readPdb(text: string): Structure {
  const list: PAtom[] = []
  const links: [string, string][] = []
  let name = ''
  for (const l of text.split(/\r\n|\r|\n/)) {
    if (/^(ATOM {2}|HETATM)/.test(l)) {
      if (!' A1'.includes(l[16] ?? ' ')) continue
      const nm = l.slice(12, 16)
      const el = element(l.slice(76, 78).trim() || (/^[ \d]/.test(nm) ? nm.trim().replace(/^\d+/, '')[0] ?? '' : nm.slice(0, 2)))
      const p: V3 = [num(l.slice(30, 38)), num(l.slice(38, 46)), num(l.slice(46, 54))]
      if (el && p.every(Number.isFinite)) list.push({ el, p, name: nm.trim(), res: l.slice(22, 27), chain: l[21] ?? '', water: WATER.test(l.slice(17, 20).trim()), het: l[0] === 'H', id: l.slice(6, 11).trim() })
    } else if (/^CONECT/.test(l)) for (const i of [11, 16, 21, 26]) { const b = l.slice(i, i + 5).trim(); if (b) links.push([l.slice(6, 11).trim(), b]) }
    else if (/^HEADER/.test(l)) name = l.slice(62, 66).trim()
    else if (/^ENDMDL/.test(l)) break
  }
  return fromProtein(list, links, name)
}

// ── CIF ──
interface Cif { one: Map<string, string>; loops: { keys: string[], rows: string[][] }[] }
export function parseCif(text: string): Cif {
  // Texts between lines that start with ";" may hold anything.
  const words: { t: string, q: boolean }[] = []
  const lines = text.split(/\r\n|\r|\n/)
  for (let i = 0; i < lines.length; i++) {
    if (lines[i][0] === ';') { const part = [lines[i].slice(1)]; while (++i < lines.length && lines[i][0] !== ';') part.push(lines[i]); words.push({ t: part.join('\n').trim(), q: true }); continue }
    for (const m of lines[i].matchAll(/'((?:[^']|'(?=\S))*)'(?=\s|$)|"((?:[^"]|"(?=\S))*)"(?=\s|$)|#.*|(\S+)/g)) {
      if (m[1] !== undefined || m[2] !== undefined) words.push({ t: m[1] ?? m[2], q: true })
      else if (m[3]) words.push({ t: m[3], q: false })
    }
  }
  const one = new Map<string, string>(), loops: Cif['loops'] = []
  const tag = (w?: { t: string, q: boolean }) => !!w && !w.q && w.t[0] === '_'
  const stop = (w?: { t: string, q: boolean }) => !w || (!w.q && (/^(loop_$|data_|save_|stop_$)/i.test(w.t) || w.t[0] === '_'))
  let blocks = 0
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    if (w.q) continue
    // The first block with atoms counts.
    if (/^data_/i.test(w.t)) { if (blocks++ && loops.some(l => l.keys.some(k => /^_atom_site/.test(k)))) break; continue }
    if (/^loop_$/i.test(w.t)) {
      const keys: string[] = [], cells: string[] = []
      while (tag(words[i + 1])) keys.push(words[++i].t.toLowerCase().replace(/^(_[a-z]+(?:_[a-z]+)*)\./, '$1_'))
      while (!stop(words[i + 1])) cells.push(words[++i].t)
      const rows: string[][] = []
      if (keys.length) for (let k = 0; k + keys.length <= cells.length; k += keys.length) rows.push(cells.slice(k, k + keys.length))
      loops.push({ keys, rows })
    } else if (tag(w) && !stop(words[i + 1])) one.set(w.t.toLowerCase().replace(/^(_[a-z]+(?:_[a-z]+)*)\./, '$1_'), words[++i].t)
  }
  return { one, loops }
}
type Op = (p: V3) => V3
export function readOp(s: string): Op | null {
  const parts = s.toLowerCase().replace(/\s/g, '').split(',')
  if (parts.length !== 3) return null
  const rows = parts.map(p => {
    const r = [0, 0, 0, 0]
    for (const [, sign, a, b, axis] of p.matchAll(/([+-]?)(?:(\d*\.?\d+)(?:\/(\d+))?\*?)?([xyz])?/g)) {
      if (!a && !axis) continue
      const v = (sign === '-' ? -1 : 1) * (a ? +a / (b ? +b : 1) : 1)
      if (axis) r['xyz'.indexOf(axis)] += v; else r[3] += v
    }
    return r
  })
  return ([x, y, z]) => rows.map(r => r[0] * x + r[1] * y + r[2] * z + r[3]) as V3
}

function readCif(text: string): Structure {
  const cif = parseCif(text)
  const loop = (has: string) => cif.loops.find(l => l.keys.includes(has))
  const name = ['_chemical_name_mineral', '_chemical_name_common', '_chemical_formula_sum', '_struct_entry_id', '_entry_id'].map(k => cif.one.get(k)).find(v => v && /^[^?.]/.test(v) && v.length < 60)?.replace(/\s+/g, ' ') ?? ''
  const big = loop('_atom_site_cartn_x')
  if (big) {
    const at = (r: string[], ...k: string[]) => { for (const q of k) { const i = big.keys.indexOf('_atom_site_' + q); if (i >= 0 && r[i] !== undefined) return r[i] } return '' }
    const first = at(big.rows[0] ?? [], 'pdbx_pdb_model_num')
    const list = big.rows.flatMap((r, i): PAtom[] => {
      if (at(r, 'pdbx_pdb_model_num') !== first || !/^([.?A1]|)$/.test(at(r, 'label_alt_id'))) return []
      const el = element(at(r, 'type_symbol') || at(r, 'label_atom_id'))
      const p: V3 = [num(at(r, 'cartn_x')), num(at(r, 'cartn_y')), num(at(r, 'cartn_z'))]
      return el && p.every(Number.isFinite) ? [{ el, p, name: at(r, 'label_atom_id', 'auth_atom_id'), res: at(r, 'label_seq_id'), chain: at(r, 'auth_asym_id', 'label_asym_id'), water: WATER.test(at(r, 'label_comp_id')), het: at(r, 'group_pdb') === 'HETATM', id: at(r, 'id') || String(i) }] : []
    })
    return fromProtein(list, [], name)
  }
  const sites = loop('_atom_site_fract_x')
  const [a, b, c] = ['a', 'b', 'c'].map(k => num(cif.one.get(`_cell_length_${k}`)))
  const [al, be, ga] = ['alpha', 'beta', 'gamma'].map(k => { const v = num(cif.one.get(`_cell_angle_${k}`)); return (Number.isFinite(v) ? v : 90) * Math.PI / 180 })
  if (!sites || ![a, b, c].every(v => v > 0)) throw new FileError('It has no unit cell with atoms in it.')
  const cg = Math.abs(ga - Math.PI / 2) < 1e-9 ? 0 : Math.cos(ga), sg = Math.sin(ga)
  const cb = Math.abs(be - Math.PI / 2) < 1e-9 ? 0 : Math.cos(be), ca = Math.abs(al - Math.PI / 2) < 1e-9 ? 0 : Math.cos(al)
  const cy = (ca - cb * cg) / sg
  const cz = Math.sqrt(Math.max(1e-9, 1 - cb * cb - cy * cy))
  const cart = ([x, y, z]: V3): V3 => [a * x + b * cg * y + c * cb * z, b * sg * y + c * cy * z, c * cz * z]
  const col = (k: string) => sites.keys.indexOf('_atom_site_' + k)
  const [ix, iy, iz, it, il, io, ig] = ['fract_x', 'fract_y', 'fract_z', 'type_symbol', 'label', 'occupancy', 'disorder_group'].map(col)
  const notes: string[] = []
  const base = sites.rows.flatMap((r): { el: string, f: V3, occ: number }[] => {
    const f: V3 = [num(r[ix]), num(r[iy]), num(r[iz])]
    const el = element((it >= 0 && r[it]) || r[il] || '')
    if (!el || !f.every(Number.isFinite)) return []
    if (ig >= 0 && !/^[.?1]$|^-?1$/.test(r[ig])) return []   // the other half of a disorder
    const occ = io >= 0 ? num(r[io]) : 1
    return [{ el, f, occ: Number.isFinite(occ) ? occ : 1 }]
  }).sort((p, q) => q.occ - p.occ)
  const opLoop = cif.loops.find(l => l.keys.some(k => /(symop_operation_xyz|equiv_pos_as_xyz)$/.test(k)))
  const opCol = opLoop?.keys.findIndex(k => /(symop_operation_xyz|equiv_pos_as_xyz)$/.test(k)) ?? -1
  const single = cif.one.get('_space_group_symop_operation_xyz') ?? cif.one.get('_symmetry_equiv_pos_as_xyz')
  const ops = (opLoop ? opLoop.rows.map(r => readOp(r[opCol])) : [single ? readOp(single) : null]).filter((o): o is Op => !!o)
  const group = cif.one.get('_symmetry_space_group_name_h-m') ?? cif.one.get('_space_group_name_h-m_alt') ?? ''
  if (!ops.length) { ops.push(p => p); if (group && !/^P\s*1$/.test(group.trim())) notes.push('The file does not list its symmetry, so only the atoms written in it are drawn.') }
  // Every atom of one cell, once.
  const wrap = (v: number) => { const w = v - Math.floor(v); return w > 1 - 1e-4 || w < 1e-4 ? 0 : w }
  const cell: { el: string, f: V3 }[] = []
  for (const s of base) for (const op of ops) {
    const f = op(s.f).map(wrap) as V3
    if (cell.some(q => { const d = q.f.map((v, i) => { const e = Math.abs(v - f[i]); return Math.min(e, 1 - e) }); return Math.hypot(d[0] * a, d[1] * b, d[2] * c) < 0.35 && Math.hypot(...near(q.f, f, cart)) < 0.3 })) continue
    if (cell.length >= MOST * 2) throw new FileError(`Its unit cell has more than ${MOST * 2} atoms.`)
    cell.push({ el: s.el, f })
  }
  const shapes: Structure['shapes'] = []
  const corners: V3[] = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]
  const K = corners.map(cart)
  const edges: Edge[] = [[0, 1], [3, 0], [0, 4], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7], [7, 4], [1, 5], [2, 6], [3, 7]].map(([p, q]) => [K[p], K[q], 'solid'])
  const mols = cell.length <= 700 ? whole(cell, cart) : null
  if (mols) {
    // Each molecule in one piece, its middle in the cell.
    const atoms: Atom3[] = [], done: V3[] = []
    for (const m of mols.all) {
      const mid = [0, 1, 2].map(k => m.reduce((s, q) => s + q.f[k], 0) / m.length)
      const by = mid.map(v => Math.floor(v + 1e-6))
      const at = mid.map((v, k) => v - by[k]) as V3
      if (done.some(d => Math.hypot(...near(d, at, cart)) < 0.05)) continue
      done.push(at)
      for (const q of m) atoms.push([q.el, ...cart(q.f.map((v, k) => v - by[k]) as V3)])
    }
    const one = mols.unique.flatMap(m => m.map((q): Atom3 => [q.el, ...cart(q.f)]))
    shapes.push(molecule(one, findOrders(one, findBonds(one))))
    shapes.push({ kind: 'cell', shape: { atoms, bonds: findBonds(atoms), edges } })
  } else {
    // Atoms on a face, an edge or a corner are drawn on every side.
    const atoms: Atom3[] = []
    for (const q of cell) for (const x of q.f[0] < 1e-3 ? [0, 1] : [0]) for (const y of q.f[1] < 1e-3 ? [0, 1] : [0]) for (const z of q.f[2] < 1e-3 ? [0, 1] : [0]) atoms.push([q.el, ...cart([q.f[0] + x, q.f[1] + y, q.f[2] + z])])
    shapes.push({ kind: 'cell', shape: { atoms, bonds: findBonds(atoms), edges } })
  }
  return { name, shapes, notes }
}
// The shortest way from one place of the lattice to another.
function near(p: V3, q: V3, cart: (v: V3) => V3): V3 { return cart(q.map((v, i) => { const d = v - p[i]; return d - Math.round(d) }) as V3) }

// The molecules a cell is made of, each in one piece; null when the bonds
// go on for ever (salts, metals, minerals).
function whole(cell: { el: string, f: V3 }[], cart: (v: V3) => V3): { all: { el: string, f: V3 }[][], unique: { el: string, f: V3 }[][] } | null {
  const n = cell.length
  const links = cell.map((): { j: number, s: V3 }[] => [])
  const P = cell.map(q => cart(q.f))
  for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) {
    const by = cart([x, y, z])
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const far = reach(cell[i].el, cell[j].el)
      if (!far) continue
      const dx = P[j][0] + by[0] - P[i][0]
      if (dx > far || dx < -far) continue
      const d = Math.hypot(dx, P[j][1] + by[1] - P[i][1], P[j][2] + by[2] - P[i][2])
      if (d > 0.5 && d < far) links[i].push({ j, s: [x, y, z] })
    }
  }
  const seen = new Map<number, string>()
  const all: { el: string, f: V3 }[][] = []
  for (let i = 0; i < n; i++) {
    if (seen.has(i)) continue
    const part: { el: string, f: V3 }[] = []
    const todo: [number, V3][] = [[i, [0, 0, 0]]]
    seen.set(i, '0,0,0')
    while (todo.length) {
      const [k, s] = todo.pop()!
      part.push({ el: cell[k].el, f: cell[k].f.map((v, q) => v + s[q]) as V3 })
      for (const l of links[k]) {
        const t = l.s.map((v, q) => v + s[q]) as V3
        const was = seen.get(l.j)
        // Back at the same atom in another cell: it never ends.
        if (was !== undefined) { if (was !== t.join()) return null; continue }
        seen.set(l.j, t.join())
        todo.push([l.j, t])
      }
    }
    all.push(part)
  }
  if (!all.some(m => m.length > 1)) return null
  // Alike by formula: drawn once.
  const formulas = new Set<string>()
  const unique = all.filter(m => { const f = m.map(q => q.el).sort().join(); if (formulas.has(f)) return false; formulas.add(f); return true })
  // Lone metal atoms and halides beside others make a salt.
  if (all.some(m => m.length === 1 && !NONMETAL.has(m[0].el))) return null
  return { all, unique }
}
