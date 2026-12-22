// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// From a name, a formula or SMILES to a molecule, as the Python
// KherveBook's Molecule cell does it (molcell.MolCell.build) through
// KherveMol: the compound library (compounds.py — get, by_formula), the
// SMILES builder (smiles.py), and chem.py's bridge to the viewer model
// (kekulize, orient, to_model). The library tables are KherveMol's own,
// in data/compounds.json (scripts/mol/export_mol_data.py).
import DATA from './data/compounds.json' with { type: 'json' }
import { DEFAULT_AZ, DEFAULT_EL, type Atom3, type Bond, emptyMol, type Mol3D, type Sketch } from './model.ts'
import {
  addHydrogens, bestEmbedding, type Compound, formulaCounts, fromSmiles, hillFormula, pySum, type SAtom, type SBond, SmilesError,
} from './smiles.ts'

interface Fullerene {
  lookup: string
  lookup_name: string
  key: string
  name: string
  category: string
  atoms: [string, number, number, number][]
  bonds: SBond[]
  charges: number[]
}

interface CompoundData {
  categories: string[]
  compounds: [string, string, string, string, string][]
  aliases: Record<string, string>
  fullerenes: Fullerene[]
}

const D = DATA as unknown as CompoundData

export interface LibraryEntry { key: string, name: string, smiles: string, category: string, formula: string }

// compounds.COMPOUNDS, in KherveMol's order.
export const COMPOUNDS: ReadonlyMap<string, LibraryEntry> = new Map(
  D.compounds.map(([key, name, smiles, category, formula]) => [key, { key, name, smiles, category, formula }]))
export const CATEGORIES: readonly string[] = D.categories
const BY_NAME = new Map<string, string>()
for (const [k, v] of COMPOUNDS) BY_NAME.set(v.name.toLowerCase(), k)      // the last of a name wins, as a dict
const FULLERENES = new Map(D.fullerenes.map(f => [f.lookup, f]))
const FULLERENE_NAMES = new Map(D.fullerenes.map(f => [f.lookup_name.toLowerCase(), f.lookup]))

export class BuildError extends Error {}

// ── chem.kekulize ────────────────────────────────────────────────────

const NORMAL_VALENCE: Record<string, number> = { B: 3, C: 4, N: 3, O: 2, P: 3, S: 2, Se: 2, As: 3 }

function targetValence(element: string, charge: number): number {
  const base = NORMAL_VALENCE[element] ?? 0
  if (['N', 'P', 'As', 'O', 'S', 'Se'].includes(element)) return base + charge
  if (element === 'B') return base - charge
  return base - Math.abs(charge)
}

// Bond orders 1 / 2 / 3, the aromatic 1.5 bonds given alternating single
// and double bonds (a perfect matching of the atoms that need one).
export function kekulize(atoms: readonly (readonly unknown[])[], bonds: readonly SBond[], charges?: number[]): Bond[] {
  const ch = charges ?? atoms.map(() => 0)
  const order = bonds.map(([i, j, o]) => [i, j, o] as SBond)
  const total = atoms.map(() => 0.0)
  const aromatic: number[] = []
  order.forEach(([i, j, o], b) => {
    const w = o === 1.5 ? 1.0 : o
    total[i] += w
    total[j] += w
    if (o === 1.5) aromatic.push(b)
  })
  if (!aromatic.length) return order.map(([i, j, o]) => [i, j, Math.trunc(o)])
  const el = atoms.map(a => String(a[0]))
  const nbrs = new Map<number, [number, number][]>()
  for (const b of aromatic) {
    const [i, j] = order[b]
    for (const a of [i, j]) {
      if (!nbrs.has(a)) nbrs.set(a, [])
      nbrs.get(a)!.push([b, a === i ? j : i])
    }
  }
  const need = new Set<number>()
  for (const a of nbrs.keys()) if (targetValence(el[a], ch[a]) - total[a] >= 0.5) need.add(a)
  const matched = new Map<number, number>()
  const doubled = new Set<number>()

  const solve = (free0: number[]): boolean => {
    const free = free0.filter(a => !matched.has(a))
    if (!free.length) return true
    const cand = new Map(free.map(a => [a, nbrs.get(a)!.filter(([, n]) => need.has(n) && !matched.has(n))]))
    let a = free[0]
    for (const x of free) if (cand.get(x)!.length < cand.get(a)!.length) a = x
    for (const [b, n] of cand.get(a)!) {
      matched.set(a, n)
      matched.set(n, a)
      doubled.add(b)
      if (solve(free.filter(x => !matched.has(x)))) return true
      matched.delete(a)
      matched.delete(n)
      doubled.delete(b)
    }
    return false
  }

  for (const comp of components(need, nbrs)) {
    if (!solve(comp)) {
      // no perfect match: keep what a greedy pass can do
      for (const a of comp) {
        if (matched.has(a)) continue
        for (const [b, n] of nbrs.get(a)!) {
          if (need.has(n) && !matched.has(n)) {
            matched.set(a, n)
            matched.set(n, a)
            doubled.add(b)
            break
          }
        }
      }
    }
  }
  return order.map(([i, j, o], b) => (o === 1.5 ? [i, j, doubled.has(b) ? 2 : 1] : [i, j, pyRoundInt(o)]))
}

const pyRoundInt = (x: number) => {
  const r = Math.round(x)
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r
}

function components(need: Set<number>, nbrs: Map<number, [number, number][]>): number[][] {
  const seen = new Set<number>()
  const out: number[][] = []
  for (const a of need) {
    if (seen.has(a)) continue
    const stack = [a]
    const comp: number[] = []
    seen.add(a)
    while (stack.length) {
      const x = stack.pop()!
      comp.push(x)
      for (const [, n] of nbrs.get(x) ?? []) {
        if (need.has(n) && !seen.has(n)) {
          seen.add(n)
          stack.push(n)
        }
      }
    }
    out.push(comp)
  }
  return out
}

// ── chem.orient ──────────────────────────────────────────────────────

// Turn a molecule so its longest axis lies along x, the next along z (up
// on screen) and the shortest along y (depth): a flat molecule faces the
// viewer. New centred (x, y, z) rows.
export function orient(atoms: readonly (readonly unknown[])[]): [number, number, number][] {
  const n = atoms.length
  if (n < 3) {
    const pts = atoms.map(a => [a[1], a[2], a[3]] as number[])
    if (n === 2) {
      const d = [0, 1, 2].map(i => pts[1][i] - pts[0][i])
      const length = Math.sqrt(pySum(d.map(v => v * v))) || 1.0
      return [[-length / 2, 0.0, 0.0], [length / 2, 0.0, 0.0]]
    }
    return atoms.map(() => [0.0, 0.0, 0.0])
  }
  const cx = [0, 1, 2].map(i => pySum(atoms.map(a => a[1 + i] as number)) / n)
  const p = atoms.map(a => [0, 1, 2].map(i => (a[1 + i] as number) - cx[i]))
  const cov = [0, 1, 2].map(i => [0, 1, 2].map(j => pySum(p.map(q => q[i] * q[j])) / n))
  const axes = eigen(cov)
  const along = (q: number[], ax: number[]) => pySum([0, 1, 2].map(i => q[i] * ax[i]))
  return p.map(q => [along(q, axes[0]), along(q, axes[2]), along(q, axes[1])])
}

// Eigenvectors of a symmetric 3×3 (Jacobi), largest eigenvalue first, as
// a right-handed orthonormal set.
function eigen(m: number[][], sweeps = 60): number[][] {
  const a = m.map(r => [...r])
  const v: number[][] = [0, 1, 2].map(i => [0, 1, 2].map(j => (i === j ? 1.0 : 0.0)))
  const pairs: [number, number][] = [[0, 1], [0, 2], [1, 2]]
  for (let s = 0; s < sweeps; s++) {
    let [p, q] = pairs[0]
    for (const t of pairs) if (Math.abs(a[t[0]][t[1]]) > Math.abs(a[p][q])) [p, q] = t
    if (Math.abs(a[p][q]) < 1e-12) break
    const th = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p])
    const c = Math.cos(th)
    const sn = Math.sin(th)
    for (let k = 0; k < 3; k++) {
      const akp = a[k][p]
      const akq = a[k][q]
      a[k][p] = c * akp - sn * akq
      a[k][q] = sn * akp + c * akq
    }
    for (let k = 0; k < 3; k++) {
      const apk = a[p][k]
      const aqk = a[q][k]
      a[p][k] = c * apk - sn * aqk
      a[q][k] = sn * apk + c * aqk
    }
    for (let k = 0; k < 3; k++) {
      const vkp = v[k][p]
      const vkq = v[k][q]
      v[k][p] = c * vkp - sn * vkq
      v[k][q] = sn * vkp + c * vkq
    }
  }
  const ord = [0, 1, 2].sort((i, j) => -a[i][i] - -a[j][j])
  const vecs = ord.map(i => [0, 1, 2].map(k => v[k][i]))
  const [x, y] = vecs
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]
  return [x, y, z]
}

// ── chem.to_model ────────────────────────────────────────────────────

export const MOLECULE_BOND = 1.6

// A viewer molecule from a built compound (aromatic bonds Kekulé-fied,
// turned to face the viewer).
export function toModel(c: Compound, name?: string, label?: string, rscale = 0.9, bond = MOLECULE_BOND): Mol3D {
  const bonds = kekulize(c.atoms, c.bonds, c.charges)
  const atoms = c.atoms.map(a => [...a] as Atom3)
  if (atoms.length >= 3) {
    orient(atoms).forEach((p, k) => { atoms[k] = [atoms[k][0], ...p] as Atom3 })
  }
  const nm = name || c.key || c.name
  return { ...emptyMol(nm), label: label || c.name || nm, az: DEFAULT_AZ, el: DEFAULT_EL, bond, rscale, atoms, bonds }
}

// compounds.get: a library compound by key, alias or name (or one of
// nano.py's fullerenes); KeyError → BuildError.
export function getCompound(key: string): Compound {
  let k = key.trim().toLowerCase().replaceAll(' ', '_')
  k = D.aliases[k] ?? k
  if (!COMPOUNDS.has(k)) k = BY_NAME.get(key.trim().toLowerCase()) ?? k
  const e = COMPOUNDS.get(k)
  if (!e) {
    let f = key.trim().toLowerCase().replaceAll(' ', '_')
    f = FULLERENE_NAMES.get(key.trim().toLowerCase()) ?? f
    const ful = FULLERENES.get(f)
    if (ful) {
      return {
        name: ful.name, smiles: '', key: ful.key, category: ful.category,
        atoms: ful.atoms.map(a => [...a] as [string, number, number, number]), bonds: ful.bonds.map(b => [...b] as SBond),
        charges: [...ful.charges],
      }
    }
    throw new BuildError(`No compound '${key}'.`)
  }
  return fromSmiles(e.smiles, e.name, k, e.category)
}

// chem.compound_model.
export function compoundModel(key: string): Mol3D {
  return toModel(getCompound(key))
}

// compounds.by_formula: library keys whose molecule has this formula.
export function byFormula(formula: string): string[] {
  let want: string
  try { want = hillFormula(formulaCounts(formula)) } catch { return [] }
  const out: string[] = []
  for (const [k, e] of COMPOUNDS) {
    try {
      if (hillFormula(formulaCounts(e.formula.split(' ')[0].replace(/[+-]+$/, ''))) === want) out.push(k)
    } catch { /* not a formula */ }
  }
  return out
}

// chem.smiles_model / entries.build_smiles without RDKit.
export function smilesModel(text: string, name = ''): Mol3D {
  let c: Compound
  try {
    c = fromSmiles(text, name || text)
  } catch (e) {
    if (e instanceof SmilesError) throw new BuildError(`SMILES '${text}': ${e.message}`)
    throw e
  }
  return toModel(c, 'smiles', name || text)
}

const FORMULA_RE = /^(?:[A-Z][a-z]?\d*)+$/

export type BuildResult = { mol: Mol3D } | { error: string }

// MolCell.build: a library name, then a formula, then SMILES.
export function buildMolecule(text0: string): BuildResult {
  const text = (text0 ?? '').trim()
  if (!text) return { error: 'not a known name, formula or SMILES' }
  try { return { mol: compoundModel(text) } } catch { /* not a library name */ }
  if (FORMULA_RE.test(text) && /\d/.test(text)) {
    const keys = byFormula(text)
    if (keys.length) {
      try { return { mol: compoundModel(keys[0]) } } catch { /* fall through */ }
    }
  }
  try {
    return { mol: smilesModel(text) }
  } catch (e) {
    return { error: e instanceof Error && e.message ? e.message : 'not a known name, formula or SMILES' }
  }
}

// The sketch → a 3D model. The Python app needs RDKit for this
// (build_from_sketch); here the sketch's graph goes straight to the
// SMILES builder's embedder — hydrogens added by the usual valences.
export function sketchModel(sketch: Sketch, label = 'Sketch'): Mol3D {
  if (!sketch.atoms.length) throw new BuildError('The sketch is empty.')
  const atoms: SAtom[] = sketch.atoms.map(([el]) => ({ element: el, aromatic: false, charge: 0, h: el === 'H' ? 0 : null }))
  const bonds: SBond[] = sketch.bonds.map(([i, j, o]) => [i, j, Number(o) || 1])
  const [a2, b2] = addHydrogens(atoms, bonds)
  if (a2.length > 400) throw new BuildError(`${a2.length} atoms: the builder takes up to 400.`)
  const coords = bestEmbedding(a2, b2)
  const c: Compound = {
    name: label, smiles: '', key: '', category: '',
    atoms: a2.map((a, k) => [a.element, ...coords[k]] as [string, number, number, number]), bonds: b2, charges: a2.map(a => a.charge),
  }
  return toModel(c, 'sketch', label)
}
