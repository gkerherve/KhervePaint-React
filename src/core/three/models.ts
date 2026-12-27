// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Molecules and crystals on the page: a group tagged with its atoms, bonds
// and view (the KhervePaint `model*` fields, which the SVG keeps), so it
// can be turned, stacked into a supercell or shown as another formula and
// still is ordinary editable art.
import CRYSTALS from '../symbols/crystals.json' with { type: 'json' }
import type { GroupItem, Item, Pt, Scene } from '../paint/paintModel.ts'
import type { SymbolSpec } from '../paint/paintSymbols.ts'
import { compoundModel } from '../mol/chem.ts'
import { findBonds } from '../mol/files.ts'
import { color as cpk, mix, radius as elRadius, vdwRadius } from '../mol/elements.ts'
import { type Atom3, type Bond, DEFAULT_AZ, DEFAULT_EL, type Edge, emptyMol, type Mol3D, molSpecs, type MolStyle, project, type V3 } from '../mol/model.ts'
import { FLAT_MODES, reprSpecs } from '../mol/repr.ts'
import { groupFrom, redraw } from './solids.ts'

interface CrystalData { label: string, atoms: Atom3[], bonds: Bond[], edges: Edge[], stack: boolean }
const C = CRYSTALS as unknown as { categories: [string, string[]][], items: Record<string, CrystalData> }
export const CRYSTAL_CATEGORIES = C.categories
export const isCrystal = (name: string) => name in C.items
export const crystalLabel = (name: string) => C.items[name]?.label ?? name
export const canStack = (name: string) => !!C.items[name]?.stack
// A crystal of the library, or one read from a file (its cell comes along).
export const isLattice = (it: Item | null | undefined): boolean => it?.type === 'group' && !!it.model && (isCrystal(String(it.model)) || !!it.model_edges)
export const stacks = (it: Item | null | undefined): boolean => it?.type === 'group' && !!it.model && (canStack(String(it.model)) || !!it.model_edges)

export interface ModelTag {
  name: string
  az: number
  el: number
  bond: number
  box: number
  repr: string
  atoms: Atom3[] | null
  bonds: Bond[] | null
  cells: number[] | null
  // Cells of the stack turned on their own, "i,j,k" → degrees about x, y, z.
  tilts: Tilts | null
  // The cell of a crystal read from a file.
  edges?: Edge[] | null
}
export type Tilts = Record<string, number[]>

export function modelOf(it: Item | null | undefined): ModelTag | null {
  if (it?.type !== 'group' || !it.model) return null
  return {
    name: String(it.model), az: Number(it.model_az ?? DEFAULT_AZ), el: Number(it.model_el ?? DEFAULT_EL), bond: Number(it.model_bond ?? 1.6),
    box: Number(it.model_box ?? 200), repr: String(it.model_repr ?? '3d'), atoms: (it.model_atoms as Atom3[]) ?? null,
    bonds: (it.model_bonds as Bond[]) ?? null, cells: (it.model_cells as number[]) ?? null,
    tilts: (it.model_tilts as Tilts) ?? null, edges: (it.model_edges as Edge[] | undefined) ?? null,
  }
}
function tag(g: GroupItem, t: ModelTag): void {
  Object.assign(g, { model: t.name, model_az: t.az, model_el: t.el, model_bond: t.bond, model_box: t.box, model_repr: t.repr,
    model_atoms: t.atoms, model_bonds: t.bonds, model_cells: t.cells, model_tilts: t.tilts })
  if (t.edges) g.model_edges = t.edges; else delete g.model_edges
}
const cellOf = (t: { name: string } & Partial<ModelTag>): CrystalData | null => (t.edges && t.atoms?.length ? { label: t.name, atoms: t.atoms, bonds: t.bonds ?? [], edges: t.edges, stack: true } : C.items[t.name] ?? null)

// A crystal's three cell vectors: its solid edges from the origin.
function vectors(c: CrystalData): V3[] {
  const zero = (p: V3) => Math.hypot(...p) < 1e-6
  return c.edges.filter(e => e[2] === 'solid' && (zero(e[0]) || zero(e[1]))).map(e => (zero(e[0]) ? e[1] : e[0])).slice(0, 3)
}
const at = (p: readonly number[]) => p.map(v => Math.round(v * 1000) / 1000).join()

function rotation([rx, ry, rz]: number[]): (p: V3) => V3 {
  const [ax, ay, az] = [rx, ry, rz].map(v => v * Math.PI / 180)
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(ax), Math.sin(ax), Math.cos(ay), Math.sin(ay), Math.cos(az), Math.sin(az)]
  return ([x, y, z]) => [cz * cy * x + (cz * sy * sx - sz * cx) * y + (cz * sy * cx + sz * sx) * z, sz * cy * x + (sz * sy * sx + cz * cx) * y + (sz * sy * cx - cz * sx) * z, -sy * x + cy * sx * y + cy * cx * z]
}
const stacked = (cells: number[] | null): cells is number[] => !!cells && cells.some(n => n > 1)

// The tilts that mean something for these cells: inside the stack, not zero.
export function cleanTilts(tilts: Tilts | null, cells: number[] | null): Tilts | null {
  if (!tilts || !stacked(cells)) return null
  const keep = Object.entries(tilts).filter(([k, t]) => t.some(v => Math.abs(v) > 1e-9) && k.split(',').every((n, q) => +n >= 0 && +n < cells[q]))
  return keep.length ? Object.fromEntries(keep) : null
}

export interface Supercell { atoms: Atom3[], bonds: Bond[], edges: Edge[], members?: Map<string, number[]> }
// The unit cell repeated nx × ny × nz, shared atoms and edges once. A tilted
// cell is a defect, not a loose grain: it turns about its own centre and the
// atoms it shares with its neighbours go with it, so those deform and the
// lattice stays joined. An atom two tilted cells share moves by the average.
// `members`: which atoms each cell has.
export function supercell(t: { name: string } & Partial<ModelTag>, cells: number[] | null, tilts: Tilts | null = null): Supercell {
  const c = cellOf(t)!
  const v = vectors(c)
  if (!stacked(cells) || !c.stack || v.length < 3) return c
  const middle = [0, 1, 2].map(q => (v[0][q] + v[1][q] + v[2][q]) / 2) as V3
  const turns = new Map(Object.entries(cleanTilts(tilts, cells) ?? {}).map(([k, t]) => [k, rotation(t)]))
  const each = (f: (key: string, mv: (p: V3) => V3) => void) => {
    for (let i = 0; i < cells[0]; i++) for (let j = 0; j < cells[1]; j++) for (let k = 0; k < cells[2]; k++) f(`${i},${j},${k}`, p => [0, 1, 2].map(q => p[q] + i * v[0][q] + j * v[1][q] + k * v[2][q]) as V3)
  }
  const spots: V3[] = [...c.atoms.map((a): V3 => [a[1], a[2], a[3]]), ...c.edges.flatMap(e => [e[0], e[1]])]
  const pulls = new Map<string, { by: V3, n: number }>()
  if (turns.size) {
    each((key, mv) => {
      const turned = turns.get(key)
      if (!turned) return
      const done = new Set<string>()
      for (const p of spots) {
        const from = mv(p)
        const node = at(from)
        if (done.has(node)) continue
        done.add(node)
        const r = turned([p[0] - middle[0], p[1] - middle[1], p[2] - middle[2]])
        const to = mv([r[0] + middle[0], r[1] + middle[1], r[2] + middle[2]])
        const pull = pulls.get(node) ?? { by: [0, 0, 0] as V3, n: 0 }
        pulls.set(node, { by: [0, 1, 2].map(q => pull.by[q] + to[q] - from[q]) as V3, n: pull.n + 1 })
      }
    })
  }
  const place = (p: V3): V3 => { const d = pulls.get(at(p)); return d ? [0, 1, 2].map(q => p[q] + d.by[q] / d.n) as V3 : p }
  const atoms: Atom3[] = []
  const bonds: Bond[] = []
  const edges: Edge[] = []
  const members = new Map<string, number[]>()
  const index = new Map<string, number>()
  const seen = new Set<string>()
  each((key, mv) => {
    const ids = c.atoms.map(a => {
      const p = mv([a[1], a[2], a[3]])
      const node = at(p)
      if (!index.has(node)) { index.set(node, atoms.length); atoms.push([a[0], ...place(p), ...a.slice(4)] as Atom3) }
      return index.get(node)!
    })
    members.set(key, ids)
    const once = (what: string, add: () => void) => { if (!seen.has(what)) { seen.add(what); add() } }
    for (const [a, b, o] of c.bonds) once('b' + [ids[a], ids[b]].sort().join(), () => bonds.push([ids[a], ids[b], o]))
    for (const [a, b, s] of c.edges) { const [p, q] = [mv(a), mv(b)]; once('e' + [at(p), at(q)].sort().join('|'), () => edges.push([place(p), place(q), s])) }
  })
  // Bonds from one cell to the next are not in the file's cell.
  return { atoms, bonds: t.edges ? findBonds(atoms) : bonds, edges, members }
}

// The molecule or crystal behind a tag; null when a file names one this
// app does not have.
export function molOf(t: ModelTag): Mol3D | null {
  const view = { az: t.az, el: t.el, bond: t.bond }
  if (cellOf(t)) return { ...emptyMol(t.name), label: crystalLabel(t.name), ...supercell(t, t.cells, t.tilts), crystal: true, rscale: 1, ...view }
  if (t.atoms?.length) return { ...emptyMol(t.name), atoms: t.atoms, bonds: t.bonds ?? [], ...view }
  for (const key of [t.name, t.name.replaceAll('_', ' '), t.name.replaceAll('_', '-')]) {
    try { return { ...compoundModel(key), ...view } } catch { /* the next spelling */ }
  }
  return null
}

const STYLE: Record<string, MolStyle> = { '3d': 'ball_and_stick', space_filling: 'space_filling', sticks: 'sticks' }

// The ball a model turns in: its middle and radius, so it has one scale
// from every side. A tilted cell changes neither for the others.
function ball(t: ModelTag, mol: Mol3D): { reach: number, c: V3 } {
  const still = t.tilts && cellOf(t) ? supercell(t, t.cells) : mol
  const n = still.atoms.length
  const c = [1, 2, 3].map(k => still.atoms.reduce((s, a) => s + Number(a[k]), 0) / n) as V3
  const rad = (a: Atom3) => (t.repr === 'space_filling' ? vdwRadius(a[0]) * t.bond : elRadius(a[0]) * mol.rscale)
  const reach = Math.max(...still.atoms.map(a => Math.hypot(Number(a[1]) - c[0], Number(a[2]) - c[1], Number(a[3]) - c[2]) * t.bond + rad(a)),
    ...(still.edges ?? []).flatMap(e => [e[0], e[1]]).map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) * t.bond))
  return { reach, c }
}
const reachOf = (t: ModelTag): number => { const mol = molOf(t); return mol?.atoms.length ? ball(t, mol).reach : 1 }

export function modelSpecs(t: ModelTag, mol = molOf(t)): SymbolSpec[] {
  if (!mol?.atoms.length) return []
  if (FLAT_MODES.includes(t.repr)) return reprSpecs(t.repr, mol.atoms, mol.bonds, t.box, t.box)
  const style = STYLE[t.repr] ?? 'ball_and_stick'
  const { reach, c } = ball(t, mol)
  const fit = molSpecs({ ...mol, az: t.az, el: t.el, bond: t.bond }, t.box, t.box, { style, scale: t.box / (2 * reach), about: project(c[0], c[1], c[2], t.az, t.el) })
  return fit.map(s => {
    if (s.shape !== 'circle') return s as unknown as SymbolSpec
    const { rim, hi, ...rest } = s
    return { ...rest, stroke: mix(rim, '#000000', 0.25), width: Math.max(0.5, s.w * 0.025), fill: { kind: 'sun', c1: mix(rim, hi, 0.28), c2: mix(hi, '#ffffff', 0.45) } } as unknown as SymbolSpec
  })
}
export { cpk }

const defaultBox = (s: Scene) => Math.min(s.width, s.height) * 0.4

export function placeModel(s: Scene, t: Partial<ModelTag> & { name: string }, where: Pt): GroupItem | null {
  const crystal = isCrystal(t.name) || !!t.edges
  const full: ModelTag = { az: crystal ? 0.45 : DEFAULT_AZ, el: crystal ? 0.3 : DEFAULT_EL, bond: crystal ? 1 : 1.6, box: defaultBox(s), repr: '3d', atoms: null, bonds: null, cells: null, tilts: null, ...t }
  const mol = molOf(full)
  if (!mol) return null
  // The atoms travel with the drawing, so any copy can still be turned.
  if (!crystal && !full.atoms) Object.assign(full, { atoms: mol.atoms, bonds: mol.bonds })
  const specs = modelSpecs(full)
  if (!specs.length) return null
  const g = groupFrom(specs, full.box, where)
  tag(g, full)
  if (!t.edges) g.symbol = `${crystal ? 'crystals' : 'molecules'}:${full.name}`
  s.items.push(g)
  return g
}

export function changeModel(g: GroupItem, change: Partial<ModelTag>): boolean {
  const old = modelOf(g)
  if (!old) return false
  const t = { ...old, ...change }
  // More cells, a bigger drawing: the atoms keep their size.
  t.tilts = cleanTilts(t.tilts, t.cells)
  if (change.cells) t.box = old.box * Math.max(...change.cells) / Math.max(1, ...(old.cells ?? [1]))
  if (change.atoms) t.box = old.box * reachOf(t) / reachOf(old)
  const [was, now] = [modelSpecs(old), modelSpecs(t)]
  if (!was.length || !now.length) return false
  redraw(g, was, old.box, now, t.box)
  tag(g, t)
  return true
}
