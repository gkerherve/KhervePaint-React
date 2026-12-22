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
}

export function modelOf(it: Item | null | undefined): ModelTag | null {
  if (it?.type !== 'group' || !it.model) return null
  return {
    name: String(it.model), az: Number(it.model_az ?? DEFAULT_AZ), el: Number(it.model_el ?? DEFAULT_EL), bond: Number(it.model_bond ?? 1.6),
    box: Number(it.model_box ?? 200), repr: String(it.model_repr ?? '3d'), atoms: (it.model_atoms as Atom3[]) ?? null,
    bonds: (it.model_bonds as Bond[]) ?? null, cells: (it.model_cells as number[]) ?? null,
  }
}
function tag(g: GroupItem, t: ModelTag): void {
  Object.assign(g, { model: t.name, model_az: t.az, model_el: t.el, model_bond: t.bond, model_box: t.box, model_repr: t.repr,
    model_atoms: t.atoms, model_bonds: t.bonds, model_cells: t.cells })
}

// A crystal's three cell vectors: its solid edges from the origin.
function vectors(c: CrystalData): V3[] {
  const zero = (p: V3) => Math.hypot(...p) < 1e-6
  return c.edges.filter(e => e[2] === 'solid' && (zero(e[0]) || zero(e[1]))).map(e => (zero(e[0]) ? e[1] : e[0])).slice(0, 3)
}
const at = (p: readonly number[]) => p.map(v => Math.round(v * 1000) / 1000).join()

// The unit cell repeated nx × ny × nz, shared atoms and edges once.
export function supercell(name: string, cells: number[] | null): { atoms: Atom3[], bonds: Bond[], edges: Edge[] } {
  const c = C.items[name]
  const v = vectors(c)
  if (!cells || !c.stack || v.length < 3 || cells.every(n => n <= 1)) return c
  const atoms: Atom3[] = []
  const bonds: Bond[] = []
  const edges: Edge[] = []
  const index = new Map<string, number>()
  const seen = new Set<string>()
  for (let i = 0; i < cells[0]; i++) {
    for (let j = 0; j < cells[1]; j++) {
      for (let k = 0; k < cells[2]; k++) {
        const mv = (p: V3): V3 => [0, 1, 2].map(q => p[q] + i * v[0][q] + j * v[1][q] + k * v[2][q]) as V3
        const ids = c.atoms.map(a => {
          const p = mv([a[1], a[2], a[3]])
          const key = at(p)
          if (!index.has(key)) { index.set(key, atoms.length); atoms.push([a[0], ...p, ...a.slice(4)] as Atom3) }
          return index.get(key)!
        })
        const once = (key: string, add: () => void) => { if (!seen.has(key)) { seen.add(key); add() } }
        for (const [a, b, o] of c.bonds) once('b' + [ids[a], ids[b]].sort().join(), () => bonds.push([ids[a], ids[b], o]))
        for (const [a, b, s] of c.edges) { const [p, q] = [mv(a), mv(b)]; once('e' + [at(p), at(q)].sort().join('|'), () => edges.push([p, q, s])) }
      }
    }
  }
  return { atoms, bonds, edges }
}

// The molecule or crystal behind a tag; null when a file names one this
// app does not have.
export function molOf(t: ModelTag): Mol3D | null {
  const view = { az: t.az, el: t.el, bond: t.bond }
  if (isCrystal(t.name)) return { ...emptyMol(t.name), label: crystalLabel(t.name), ...supercell(t.name, t.cells), crystal: true, rscale: 1, ...view }
  if (t.atoms?.length) return { ...emptyMol(t.name), atoms: t.atoms, bonds: t.bonds ?? [], ...view }
  for (const key of [t.name, t.name.replaceAll('_', ' '), t.name.replaceAll('_', '-')]) {
    try { return { ...compoundModel(key), ...view } } catch { /* the next spelling */ }
  }
  return null
}

const STYLE: Record<string, MolStyle> = { '3d': 'ball_and_stick', space_filling: 'space_filling', sticks: 'sticks' }

export function modelSpecs(t: ModelTag, mol = molOf(t)): SymbolSpec[] {
  if (!mol?.atoms.length) return []
  if (FLAT_MODES.includes(t.repr)) return reprSpecs(t.repr, mol.atoms, mol.bonds, t.box, t.box)
  const style = STYLE[t.repr] ?? 'ball_and_stick'
  // One scale from every side: fitted to the ball the model turns in.
  const n = mol.atoms.length
  const c = [1, 2, 3].map(k => mol.atoms.reduce((s, a) => s + Number(a[k]), 0) / n)
  const rad = (a: Atom3) => (style === 'space_filling' ? vdwRadius(a[0]) * t.bond : elRadius(a[0]) * mol.rscale)
  const reach = Math.max(...mol.atoms.map(a => Math.hypot(Number(a[1]) - c[0], Number(a[2]) - c[1], Number(a[3]) - c[2]) * t.bond + rad(a)),
    ...(mol.edges ?? []).flatMap(e => [e[0], e[1]]).map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) * t.bond))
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
  const crystal = isCrystal(t.name)
  const full: ModelTag = { az: crystal ? 0.45 : DEFAULT_AZ, el: crystal ? 0.3 : DEFAULT_EL, bond: crystal ? 1 : 1.6, box: defaultBox(s), repr: '3d', atoms: null, bonds: null, cells: null, ...t }
  const mol = molOf(full)
  if (!mol) return null
  // The atoms travel with the drawing, so any copy can still be turned.
  if (!crystal && !full.atoms) Object.assign(full, { atoms: mol.atoms, bonds: mol.bonds })
  const specs = modelSpecs(full, mol)
  if (!specs.length) return null
  const g = groupFrom(specs, full.box, where)
  tag(g, full)
  g.symbol = `${crystal ? 'crystals' : 'molecules'}:${full.name}`
  s.items.push(g)
  return g
}

export function changeModel(g: GroupItem, change: Partial<ModelTag>): boolean {
  const old = modelOf(g)
  if (!old) return false
  const t = { ...old, ...change }
  // More cells, a bigger drawing: the atoms keep their size.
  if (change.cells) t.box = old.box * Math.max(...change.cells) / Math.max(1, ...(old.cells ?? [1]))
  const [was, now] = [modelSpecs(old), modelSpecs(t)]
  if (!was.length || !now.length) return false
  redraw(g, was, old.box, now, t.box)
  tag(g, t)
  return true
}
