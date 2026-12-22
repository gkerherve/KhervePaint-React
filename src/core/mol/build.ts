// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The molecule builder's edits: add, change, join and delete atoms of a 3D
// molecule. Every edit returns a new molecule, or a reason it cannot be
// done. New atoms go where the bonds of their neighbour point (linear, flat
// or tetrahedral), and hydrogens fill what is left when asked.
import { orient } from './chem.ts'
import { bondLength, valence } from './elements.ts'
import type { Atom3, Bond, V3 } from './model.ts'
import { bestEmbedding } from './smiles.ts'

export interface Build { atoms: Atom3[], bonds: Bond[] }
export type Edit = Build & { at?: number }
export const MOST_ATOMS = 400

export class EditError extends Error {}
const no = (why: string): never => { throw new EditError(why) }

const xyz = (a: Atom3): V3 => [a[1], a[2], a[3]]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mix3 = (a: V3, k: number, b: V3, l: number): V3 => [a[0] * k + b[0] * l, a[1] * k + b[1] * l, a[2] * k + b[2] * l]
const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]]
const len = (a: V3) => Math.hypot(...a)
const unit = (a: V3): V3 => { const n = len(a); return n < 1e-9 ? [1, 0, 0] : [a[0] / n, a[1] / n, a[2] / n] }
const perp = (d: V3): V3 => unit(cross(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0]))

const copy = (m: Build): Build => ({ atoms: m.atoms.map(a => [...a] as Atom3), bonds: m.bonds.map(b => [...b] as Bond) })
export const neighbours = (m: Build, i: number) => m.bonds.flatMap(([a, b, order]) => (a === i ? [{ k: b, order }] : b === i ? [{ k: a, order }] : []))
export const freeValence = (m: Build, i: number) => valence(m.atoms[i][0]) - neighbours(m, i).reduce((s, n) => s + n.order, 0)
const hydrogensOf = (m: Build, i: number) => neighbours(m, i).filter(n => m.atoms[n.k][0] === 'H').map(n => n.k)

// The direction of one more bond of `order` at atom i.
function direction(m: Build, i: number, order: number): V3 {
  const near = neighbours(m, i)
  const here = xyz(m.atoms[i])
  const dirs = near.map(n => unit(sub(xyz(m.atoms[n.k]), here)))
  const orders = [...near.map(n => n.order), order]
  const straight = orders.some(o => o >= 3) || orders.filter(o => o === 2).length >= 2
  const flat = !straight && orders.includes(2)
  if (!dirs.length) return [1, 0, 0]
  if (dirs.length === 1) {
    const back = neg(dirs[0])
    if (straight) return back
    // Away from the atom before the neighbour, so a chain grows as a zig-zag.
    const k = near[0].k
    const before = neighbours(m, k).filter(n => n.k !== i).sort((a, b) => Number(m.atoms[a.k][0] === 'H') - Number(m.atoms[b.k][0] === 'H'))[0]
    const prev = before ? unit(sub(xyz(m.atoms[before.k]), xyz(m.atoms[k]))) : null
    let side = prev ? sub(prev, mix3(dirs[0], dot(prev, dirs[0]), [0, 0, 0], 0)) : perp(back)
    side = len(side) < 1e-6 ? perp(back) : unit(side)
    const angle = (flat ? 60 : 70.5288) * Math.PI / 180
    return unit(mix3(back, Math.cos(angle), side, prev ? -Math.sin(angle) : Math.sin(angle)))
  }
  const sum = dirs.reduce((s, d) => mix3(s, 1, d, 1), [0, 0, 0] as V3)
  const away = len(sum) < 1e-3 ? perp(dirs[0]) : unit(neg(sum))
  if (dirs.length === 2 && !flat && !straight) {
    let normal = cross(dirs[0], dirs[1])
    normal = len(normal) < 1e-6 ? perp(dirs[0]) : unit(normal)
    return unit(mix3(away, 0.577, normal, 0.816))
  }
  return away
}

// Take atoms out; `keep` says where another atom is afterwards.
function without(m: Build, gone: readonly number[]): { m: Build, keep: (i: number) => number } {
  const out = new Set(gone)
  const where = new Map<number, number>()
  const atoms = m.atoms.filter((_, i) => { if (out.has(i)) return false; where.set(i, where.size); return true })
  const bonds = m.bonds.filter(([a, b]) => !out.has(a) && !out.has(b)).map(([a, b, o]): Bond => [where.get(a)!, where.get(b)!, o])
  return { m: { atoms, bonds }, keep: i => where.get(i) ?? -1 }
}

// Room for `need` more bonds at atom i, giving up its hydrogens.
function makeRoom(m: Build, i: number, need: number): { gone: number[], dir: V3 | null } {
  const short = need - freeValence(m, i)
  const hs = hydrogensOf(m, i)
  if (short > hs.length) no(`${m.atoms[i][0]} has no free bond here.`)
  const gone = short > 0 ? hs.slice(-short) : []
  return { gone, dir: gone.length ? unit(sub(xyz(m.atoms[gone[0]]), xyz(m.atoms[i]))) : null }
}

function fill(m: Build, which: readonly number[]): Build {
  const out = copy(m)
  for (const i of which) {
    if (out.atoms[i][0] === 'H') continue
    while (freeValence(out, i) > 0 && out.atoms.length < MOST_ATOMS) {
      const d = direction(out, i, 1)
      const p = mix3(xyz(out.atoms[i]), 1, d, bondLength('H', out.atoms[i][0], 1))
      out.atoms.push(['H', ...p])
      out.bonds.push([i, out.atoms.length - 1, 1])
    }
  }
  return out
}
const all = (m: Build) => m.atoms.map((_, i) => i)
export const fillHydrogens = (m: Build): Build => fill(m, all(m))
export const dropHydrogens = (m: Build): Build => { const hs = all(m).filter(i => m.atoms[i][0] === 'H'); return hs.length === m.atoms.length ? m : without(m, hs).m }

// A first atom, or one bonded to `anchor`.
export function addAtom(m: Build, anchor: number | null, element: string, order = 1, hydrogens = true): Edit {
  if (m.atoms.length >= MOST_ATOMS) no(`A molecule here has ${MOST_ATOMS} atoms at most.`)
  if (anchor === null) {
    if (m.atoms.length) no('Pick the atom to bond it to first.')
    const one: Build = { atoms: [[element, 0, 0, 0]], bonds: [] }
    return { ...(hydrogens ? fill(one, [0]) : one), at: 0 }
  }
  if (valence(element) < order) no(`${element} takes ${valence(element) || 'no'} bond${valence(element) === 1 ? '' : 's'}.`)
  const { gone, dir } = makeRoom(m, anchor, order)
  const cut = without(m, gone)
  const out = copy(cut.m)
  const a = cut.keep(anchor)
  // A single bond takes the hydrogen's place; a double one flattens the atom.
  const d = order === 1 && dir ? dir : direction(out, a, order)
  out.atoms.push([element, ...mix3(xyz(out.atoms[a]), 1, d, bondLength(element, out.atoms[a][0], order))])
  const at = out.atoms.length - 1
  out.bonds.push([a, at, order])
  if (order > 1 && hydrogens) return refill(out, [a, at], at)
  return { ...(hydrogens ? fill(out, [a, at]) : out), at }
}

// Hydrogens of these atoms placed afresh.
function refill(m: Build, which: readonly number[], at?: number): Edit {
  const cut = without(m, [...new Set(which.flatMap(i => (m.atoms[i][0] === 'H' ? [] : hydrogensOf(m, i))))])
  return { ...fill(cut.m, which.map(cut.keep).filter(i => i >= 0)), ...(at === undefined ? {} : { at: cut.keep(at) }) }
}

export function setElement(m: Build, i: number, element: string, hydrogens = true): Edit {
  const heavy = neighbours(m, i).filter(n => m.atoms[n.k][0] !== 'H').reduce((s, n) => s + n.order, 0)
  if (heavy > valence(element)) no(`${element} takes ${valence(element) || 'no'} bond${valence(element) === 1 ? '' : 's'}; this atom has ${heavy}.`)
  const extra = -freeValence({ ...m, atoms: m.atoms.map((a, k) => (k === i ? [element, a[1], a[2], a[3]] as Atom3 : a)) }, i)
  const cut = without(m, extra > 0 ? hydrogensOf(m, i).slice(-extra) : [])
  const at = cut.keep(i)
  const out = copy(cut.m)
  out.atoms[at] = [element, out.atoms[at][1], out.atoms[at][2], out.atoms[at][3]]
  return hydrogens ? refill(out, [at], at) : { ...out, at }
}

const between = (m: Build, a: number, b: number) => m.bonds.findIndex(([p, q]) => (p === a && q === b) || (p === b && q === a))
export const bondOf = (m: Build, a: number, b: number): number => m.bonds[between(m, a, b)]?.[2] ?? 0

// The bond between two atoms: made, changed, or with order 0 taken away.
export function setBond(m: Build, a: number, b: number, order: number, hydrogens = true): Edit {
  if (a === b) no('Pick two atoms.')
  const had = bondOf(m, a, b)
  if (order === had) return { ...m, at: a }
  const gone = new Set<number>()
  if (order > had) for (const [i, other] of [[a, b], [b, a]]) for (const h of makeRoom(m, i, order - had).gone) { if (h === other) no('That hydrogen is already bonded.'); gone.add(h) }
  const cut = without(m, [...gone])
  const [p, q] = [cut.keep(a), cut.keep(b)]
  if (p < 0 || q < 0) no(`${m.atoms[p < 0 ? a : b][0]} has no free bond here.`)
  const out = copy(cut.m)
  const n = between(out, p, q)
  if (!order) out.bonds.splice(n, 1)
  else if (n < 0) out.bonds.push([p, q, order])
  else out.bonds[n][2] = order
  return hydrogens ? refill(out, [p, q], p) : { ...out, at: p }
}

export function deleteAtom(m: Build, i: number, hydrogens = true): Build {
  const near = neighbours(m, i).map(n => n.k)
  const isH = m.atoms[i][0] === 'H'
  // Its own hydrogens go too: they would float.
  const cut = without(m, [i, ...(isH ? [] : hydrogensOf(m, i))])
  return hydrogens && !isH ? fill(cut.m, near.map(cut.keep).filter(k => k >= 0)) : cut.m
}

export function moveAtom(m: Build, i: number, by: V3): Build {
  return { ...m, atoms: m.atoms.map((a, k) => (k === i ? [a[0], a[1] + by[0], a[2] + by[1], a[3] + by[2], ...a.slice(4)] as Atom3 : a)) }
}

// The molecules of a drawing in pieces: which atoms hang together.
function pieces(m: Build): number[][] {
  const seen = new Set<number>()
  return all(m).flatMap(start => {
    if (seen.has(start)) return []
    const group = [start]
    seen.add(start)
    for (let q = 0; q < group.length; q++) for (const { k } of neighbours(m, group[q])) if (!seen.has(k)) { seen.add(k); group.push(k) }
    return [group]
  })
}

// Bond lengths and angles as they are in nature, for the same bonds. Each
// piece keeps its place.
export function tidy(m: Build): Build {
  const out = copy(m)
  for (const group of pieces(m)) {
    if (group.length < 2) continue
    const where = new Map(group.map((g, k) => [g, k]))
    const coords = orient(bestEmbedding(group.map(g => ({ element: m.atoms[g][0], aromatic: false, charge: 0, h: 0 })),
      m.bonds.filter(b => where.has(b[0])).map(([a, b, o]) => [where.get(a)!, where.get(b)!, o])).map((p, k) => [m.atoms[group[k]][0], ...p]))
    const middle = (ps: readonly V3[]): V3 => { const s = ps.reduce((t, p) => mix3(t, 1, p, 1), [0, 0, 0] as V3); return [s[0] / ps.length, s[1] / ps.length, s[2] / ps.length] }
    const shift = pieces(m).length > 1 ? sub(middle(group.map(g => xyz(m.atoms[g]))), middle(coords)) : [0, 0, 0] as V3
    group.forEach((g, k) => { out.atoms[g] = [m.atoms[g][0], ...mix3(coords[k], 1, shift, 1)] })
  }
  return out
}
