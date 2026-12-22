// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// SMILES in, 3D atoms out, with no chemistry package: a port, function for
// function, of KherveMol's smiles.py (its own pure-Python builder, the one
// KherveMol uses without RDKit and the Python KherveBook's .venv uses).
//
// 1. parseSmiles reads the organic subset, bracket atoms, bond orders,
//    branches, ring closures and '.'; implicit hydrogens become real atoms.
// 2. embed places each atom in a free slot of its neighbour's VSEPR shape,
//    whole rings at once, then _relax settles bond lengths, angles and
//    clashes by gradient steps.
//
// The arithmetic follows Python's order of operations, and Python 3.12+'s
// compensated sum() (pySum), so the coordinates match KherveMol's.
import { covalentRadius, isElement, smilesVdw, VALENCE_ELECTRONS, weight } from './elements.ts'

export type V3 = [number, number, number]

export interface SAtom { element: string, aromatic: boolean, charge: number, h: number | null }
export type SBond = [number, number, number]

export class SmilesError extends Error {}

const VALENCES: Record<string, number[]> = {
  B: [3], C: [4], N: [3, 5], O: [2], P: [3, 5], S: [2, 4, 6], F: [1], Cl: [1], Br: [1], I: [1],
}
const ORGANIC = ['Cl', 'Br', 'B', 'C', 'N', 'O', 'P', 'S', 'F', 'I']
const AROMATIC: Record<string, string> = { b: 'B', c: 'C', n: 'N', o: 'O', p: 'P', s: 'S', se: 'Se', as: 'As' }
const BOND: Record<string, number> = { '-': 1.0, '=': 2.0, '#': 3.0, ':': 1.5, '/': 1.0, '\\': 1.0 }
const SHORTEN: Record<string, number> = { 1: 1.0, 1.5: 0.93, 2: 0.87, 3: 0.79 }
// Most atoms (hydrogens included) one molecule may have.
export const MAX_ATOMS = 400

// Python 3.12+'s sum() of floats: Neumaier's compensated summation.
export function pySum(xs: Iterable<number>): number {
  let f = 0
  let c = 0
  for (const x of xs) {
    const t = f + x
    if (Math.abs(f) >= Math.abs(x)) c += (f - t) + x
    else c += (x - t) + f
    f = t
  }
  if (c && Number.isFinite(c)) f += c
  return f
}

export interface Compound {
  name: string
  smiles: string
  atoms: [string, number, number, number][]
  bonds: SBond[]
  charges: number[]
  key: string
  category: string
}

export function composition(atoms: readonly (readonly unknown[])[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const a of atoms) { const e = String(a[0]); counts[e] = (counts[e] ?? 0) + 1 }
  return counts
}

export function compoundFormula(c: Compound): string {
  return hillFormula(composition(c.atoms), c.charges.reduce((s, x) => s + x, 0))
}

export function compoundMass(c: Compound): number {
  return pySum(c.atoms.map(a => weight(a[0])))
}

// Hill order: C, then H, then the rest alphabetically (all alphabetical
// without carbon); a charge appended ("H4N+", "O4S 2-").
export function hillFormula(counts: Record<string, number>, charge = 0): string {
  const keys = Object.keys(counts)
  const order = 'C' in counts
    ? ['C', 'H', ...keys.filter(e => e !== 'C' && e !== 'H').sort()]
    : [...keys].sort()
  let text = order.filter(e => e in counts).map(e => `${e}${counts[e] > 1 ? counts[e] : ''}`).join('')
  if (charge) {
    const mag = Math.abs(charge)
    text += (mag > 1 ? ` ${mag}` : '') + (charge > 0 ? '+' : '-')
  }
  return text
}

// ── parsing ──────────────────────────────────────────────────────────

const BRACKET = /\[(\d*)([A-Z][a-z]?|se|as|[bcnops])(@{0,2}(?:TH|AL|SP|TB|OH)?\d*)(H\d*)?([+-]{1,3}\d*)?(?::\d+)?\]/y

const isDigit = (ch: string) => ch >= '0' && ch <= '9'

// (atoms, bonds): bonds (i, j, order), order 1.5 for aromatic.
export function parseSmiles(text: string): [SAtom[], SBond[]] {
  const s = text.trim()
  if (!s) throw new SmilesError('An empty SMILES string.')
  const atoms: SAtom[] = []
  const bonds: SBond[] = []
  const stack: number[] = []
  const rings = new Map<string, [number, number | null]>()
  let prev: number | null = null
  let order: number | null = null
  let i = 0

  const addBond = (a: number, b: number, o: number | null) => {
    if (a === b || bonds.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) {
      throw new SmilesError(`A bond from atom ${a + 1} to itself or twice.`)
    }
    const both = atoms[a].aromatic && atoms[b].aromatic
    bonds.push([a, b, o !== null ? o : (both ? 1.5 : 1.0)])
  }

  while (i < s.length) {
    const ch = s[i]
    if (ch === '(') {
      if (prev === null) throw new SmilesError(`A branch with nothing before it (position ${i + 1}).`)
      stack.push(prev)
      i += 1
      continue
    }
    if (ch === ')') {
      if (!stack.length) throw new SmilesError(`An unmatched ')' at position ${i + 1}.`)
      prev = stack.pop()!
      i += 1
      continue
    }
    if (ch in BOND) {
      order = BOND[ch]
      i += 1
      continue
    }
    if (ch === '.') {
      prev = null
      order = null
      i += 1
      continue
    }
    if (isDigit(ch) || ch === '%') {
      let num: string
      if (ch === '%') { num = s.slice(i + 1, i + 3); i += 3 } else { num = ch; i += 1 }
      if (prev === null) throw new SmilesError('A ring number with no atom before it.')
      const open = rings.get(num)
      if (open) {
        rings.delete(num)
        addBond(open[0], prev, order !== null ? order : open[1])
      } else {
        rings.set(num, [prev, order])
      }
      order = null
      continue
    }
    let atom: SAtom
    if (ch === '[') {
      BRACKET.lastIndex = i
      const m = BRACKET.exec(s)
      if (!m) throw new SmilesError(`Cannot read the bracket atom at position ${i + 1}.`)
      const sym = m[2]
      const aromatic = sym === sym.toLowerCase() && sym !== sym.toUpperCase()   // str.islower()
      const element = aromatic ? (AROMATIC[sym] ?? sym) : sym
      const h = m[4]
      const hcount = h ? (h.slice(1) ? parseInt(h.slice(1), 10) : 1) : 0
      let charge = 0
      if (m[5]) {
        const sign = m[5][0] === '+' ? 1 : -1
        const rest = m[5].replace(/^[+-]+/, '')
        charge = sign * (rest ? parseInt(rest, 10) : m[5].length)
      }
      atom = { element, aromatic, charge, h: hcount }
      i = BRACKET.lastIndex
    } else {
      const two = s.slice(i, i + 2)
      let element: string
      let aromatic: boolean
      if (two === 'Cl' || two === 'Br') { element = two; aromatic = false; i += 2 } else if (two === 'se' || two === 'as') {
        element = AROMATIC[two]; aromatic = true; i += 2
      } else if (ch in AROMATIC) { element = AROMATIC[ch]; aromatic = true; i += 1 } else if (ORGANIC.includes(ch)) {
        element = ch; aromatic = false; i += 1
      } else {
        throw new SmilesError(`'${ch}' at position ${i + 1} is not an atom SMILES knows (put other elements in brackets, e.g. [Na+]).`)
      }
      atom = { element, aromatic, charge: 0, h: null }
    }
    if (!isElement(atom.element)) throw new SmilesError(`Unknown element '${atom.element}'.`)
    atoms.push(atom)
    if (prev !== null) addBond(prev, atoms.length - 1, order)
    prev = atoms.length - 1
    order = null
  }
  if (stack.length) throw new SmilesError("A '(' is never closed.")
  if (rings.size) throw new SmilesError(`Ring bond ${[...rings.keys()].join(', ')} is never closed.`)
  return [atoms, bonds]
}

// Implicit hydrogens of organic-subset atoms and the explicit ones of
// bracket atoms, as real atoms bonded to their owner.
export function addHydrogens(atoms0: SAtom[], bonds0: SBond[]): [SAtom[], SBond[]] {
  const atoms = atoms0.map(a => ({ ...a }))
  const bonds = [...bonds0]
  const n = atoms.length
  for (let idx = 0; idx < n; idx++) {
    const a = atoms[idx]
    let count: number
    if (a.h === null) {
      const mine = bonds.filter(([x, y]) => x === idx || y === idx)
      const arom = mine.filter(b => b[2] === 1.5)
      const other = mine.filter(b => b[2] !== 1.5).map(b => b[2])
      const used = pySum(other) + arom.length + (a.aromatic ? 1 : 0)
      let vals = VALENCES[a.element] ?? [0]
      if (a.aromatic) vals = vals.slice(0, 1)
      const fits = vals.filter(v => v >= used)
      count = fits.length ? Math.round(fits[0] - used) : 0
    } else {
      count = a.h
    }
    for (let k = 0; k < Math.max(count, 0); k++) {
      atoms.push({ element: 'H', aromatic: false, charge: 0, h: 0 })
      bonds.push([idx, atoms.length - 1, 1.0])
    }
  }
  return [atoms, bonds]
}

// ── vectors ──────────────────────────────────────────────────────────

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

function unit(v: V3): V3 {
  const n = Math.sqrt(dot(v, v))
  return n > 1e-12 ? [v[0] / n, v[1] / n, v[2] / n] : [1.0, 0.0, 0.0]
}

// The part of v at right angles to unit u.
const perp = (v: V3, u: V3): V3 => sub(v, mul(u, dot(v, u)))

function anyPerp(u: V3): V3 {
  const helper: V3 = Math.abs(u[2]) < 0.9 ? [0.0, 0.0, 1.0] : [0.0, 1.0, 0.0]
  return unit(cross(helper, u))
}

const RAD = Math.PI / 180.0
const DEG = 180.0 / Math.PI

// ── geometry ─────────────────────────────────────────────────────────

export function bondLength(e1: string, e2: string, order: number): number {
  return (covalentRadius(e1) + covalentRadius(e2)) * (SHORTEN[String(order)] ?? 1.0)
}

const S3 = Math.sqrt(3) / 2
// Slot directions per electron-domain count; lone pairs take the last.
const TEMPLATES: Record<number, V3[]> = {
  1: [[1.0, 0.0, 0.0]],
  2: [[1.0, 0.0, 0.0], [-1.0, 0.0, 0.0]],
  3: [[1.0, 0.0, 0.0], [-0.5, S3, 0.0], [-0.5, -S3, 0.0]],
  4: [[1.0, 0.0, 0.0], [-1 / 3, Math.sqrt(8 / 9), 0.0], [-1 / 3, -Math.sqrt(2 / 9), Math.sqrt(2 / 3)],
    [-1 / 3, -Math.sqrt(2 / 9), -Math.sqrt(2 / 3)]],
  5: [[0.0, 0.0, 1.0], [0.0, 0.0, -1.0], [1.0, 0.0, 0.0], [-0.5, S3, 0.0], [-0.5, -S3, 0.0]],
  6: [[1.0, 0.0, 0.0], [-1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, -1.0, 0.0], [0.0, 0.0, 1.0], [0.0, 0.0, -1.0]],
}

// (neighbours, lone pairs) of atom idx.
export function domains(atoms: SAtom[], bonds: SBond[], idx: number): [number, number] {
  const a = atoms[idx]
  const mine = bonds.filter(([x, y]) => x === idx || y === idx).map(b => b[2])
  const ve = VALENCE_ELECTRONS[a.element]
  let lone = 0
  if (ve !== undefined) lone = Math.max(0, Math.floor((ve - a.charge - pySum(mine)) / 2))
  const n = mine.length
  lone = n <= 6 ? Math.min(lone, 6 - n) : 0
  return [n, lone]
}

// The VSEPR bond angle: lone pairs squeeze it (water 104.5, ammonia 107).
export function idealAngle(neighbours: number, lone: number): number {
  const count = neighbours + lone
  if (count === 2) return 180.0
  if (count === 3) return 120.0 - 2.0 * lone
  return 109.47 - 2.5 * lone
}

type Nbrs = [number, number][][]

// The smallest ring through each ring bond (cycle order), smallest first.
export function findRings(n: number, nbrs: Nbrs): number[][] {
  const rings: number[][] = []
  const seen = new Set<string>()
  for (let a = 0; a < n; a++) {
    if (nbrs[a].length < 2) continue
    for (const [b] of nbrs[a]) {
      if (b < a || nbrs[b].length < 2) continue
      const prev = new Map<number, number | null>([[a, null]])
      let frontier = [a]
      let found = false
      while (frontier.length && !found) {
        const nxt: number[] = []
        for (const x of frontier) {
          for (const [y] of nbrs[x]) {
            if (((x === a && y === b) || (x === b && y === a)) || prev.has(y)) continue
            prev.set(y, x)
            if (y === b) { found = true; break }
            nxt.push(y)
          }
          if (found) break
        }
        frontier = nxt
      }
      if (!found) continue
      const path = [b]
      while (path[path.length - 1] !== a) path.push(prev.get(path[path.length - 1])!)
      const key = [...new Set(path)].sort((p, q) => p - q).join(',')
      if (!seen.has(key) && path.length <= 12) {
        seen.add(key)
        rings.push(path)
      }
    }
  }
  // list.sort is stable, as Array.sort is.
  rings.sort((p, q) => p.length - q.length)
  return rings
}

function centroid(points: V3[]): V3 {
  const k = points.length
  return [0, 1, 2].map(c => pySum(points.map(p => p[c])) / k) as V3
}

const orderOf = (list: [number, number][], b: number, dflt: number): number => {
  // dict(nbrs[a]).get(b): the last pair for b wins.
  let o = dflt
  for (const [x, y] of list) if (x === b) o = y
  return o
}

// 3D positions (Å) for a parsed molecule with hydrogens, placed outward
// from atom start.
export function embed(atoms: SAtom[], bonds: SBond[], start = 0): V3[] {
  const n = atoms.length
  const nbrs: Nbrs = Array.from({ length: n }, () => [])
  for (const [x, y, o] of bonds) {
    nbrs[x].push([y, o])
    nbrs[y].push([x, o])
  }
  // heavy atoms take slots first (a stable sort on "is hydrogen")
  for (const lst of nbrs) lst.sort((p, q) => Number(atoms[p[0]].element === 'H') - Number(atoms[q[0]].element === 'H'))
  const dom = atoms.map((_, i) => domains(atoms, bonds, i))
  const rings = findRings(n, nbrs)
  const ringDone = rings.map(() => false)
  const pos: (V3 | null)[] = new Array(n).fill(null)
  const parent: (number | null)[] = new Array(n).fill(null)
  const order = new Map<number, number>()

  const ringLength = (ring: number[]) => {
    const k = ring.length
    let total = 0.0
    for (let i = 0; i < k; i++) {
      const a = ring[i]
      const b = ring[(i + 1) % k]
      total += bondLength(atoms[a].element, atoms[b].element, orderOf(nbrs[a], b, 1.0))
    }
    return total / k
  }

  const puckered = (ring: number[]) => ring.every(x => dom[x][0] + dom[x][1] >= 4)

  const placePolygon = (ring: number[], st: number, radial: V3, side: V3, queue: number[]) => {
    const k = ring.length
    const L = ringLength(ring)
    const R = L / (2 * Math.sin(Math.PI / k))
    const centre = add(pos[st]!, mul(radial, R))
    const normal = cross(radial, side)
    const i0 = ring.indexOf(st)
    const cyc = [...ring.slice(i0), ...ring.slice(0, i0)]
    const pucker = puckered(ring) ? 0.25 : 0.0
    for (let m = 0; m < cyc.length; m++) {
      const x = cyc[m]
      if (pos[x] !== null) continue
      const t = 2 * Math.PI * m / k
      const p = add(centre, add(mul(radial, -R * Math.cos(t)), mul(side, R * Math.sin(t))))
      pos[x] = add(p, mul(normal, pucker * (m % 2 === 0 ? 1 : -1)))
      parent[x] = cyc[(m - 1 + cyc.length) % cyc.length]
      queue.push(x)
    }
  }

  const placeFused = (ring: number[], i: number, queue: number[]): boolean => {
    const k = ring.length
    const L = ringLength(ring)
    const A = ring[i]
    const B = ring[(i + 1) % k]
    const host = rings.find((r, j) => ringDone[j] && r.includes(A) && r.includes(B))
    if (!host) return false
    const hc = centroid(host.map(x => pos[x]!))
    const normal = unit(cross(sub(pos[host[0]]!, hc), sub(pos[host[1]]!, hc)))
    const mid = mul(add(pos[A]!, pos[B]!), 0.5)
    const e = unit(sub(pos[B]!, pos[A]!))
    let out = unit(cross(normal, e))
    if (dot(out, sub(hc, mid)) > 0) out = mul(out, -1.0)
    const R = L / (2 * Math.sin(Math.PI / k))
    const apothem = L / (2 * Math.tan(Math.PI / k))
    const centre = add(mid, mul(out, apothem))
    const u1 = unit(sub(pos[A]!, centre))
    const u2 = unit(cross(normal, u1))
    const vb = sub(pos[B]!, centre)
    const delta = Math.atan2(dot(vb, u2), dot(vb, u1))
    for (let j = 2; j < k; j++) {
      const x = ring[(i + j) % k]
      if (pos[x] === null) {
        const t = j * delta
        pos[x] = add(centre, add(mul(u1, R * Math.cos(t)), mul(u2, R * Math.sin(t))))
        parent[x] = ring[(i + j - 1) % k]
        queue.push(x)
      }
    }
    return true
  }

  const reachRings = (atom: number, cameFrom: number | null, queue: number[]) => {
    let changed = true
    while (changed) {
      changed = false
      for (let ri = 0; ri < rings.length; ri++) {
        const ring = rings[ri]
        if (ringDone[ri]) continue
        const placed = ring.filter(x => pos[x] !== null)
        if (!placed.length) continue
        const k = ring.length
        if (placed.length === 1 && placed[0] === atom) {
          let radial: V3
          let side: V3
          if (cameFrom === null) {
            radial = [1.0, 0.0, 0.0]
            side = [0.0, 1.0, 0.0]
          } else {
            radial = unit(sub(pos[atom]!, pos[cameFrom]!))
            const grand = nbrs[cameFrom].filter(([g]) => g !== atom && pos[g] !== null).map(([g]) => pos[g]!)
            side = grand.length ? perp(sub(grand[0], pos[cameFrom]!), radial) : [0.0, 0.0, 0.0]
            side = dot(side, side) > 1e-9 ? unit(side) : anyPerp(radial)
          }
          placePolygon(ring, atom, radial, side, queue)
          ringDone[ri] = changed = true
          continue
        }
        for (let i = 0; i < k; i++) {
          if (pos[ring[i]] !== null && pos[ring[(i + 1) % k]] !== null) {
            if (placeFused(ring, i, queue)) ringDone[ri] = changed = true
            break
          }
        }
      }
    }
  }

  let offset = 0.0
  const roots = [start, ...Array.from({ length: n }, (_, k) => k).filter(k => k !== start)]
  for (const root of roots) {
    if (pos[root] !== null) continue
    const componentStart = order.size
    pos[root] = [offset, 0.0, 0.0]
    const queue = [root]
    reachRings(root, null, queue)
    while (queue.length) {
      const a = queue.shift()!
      order.set(a, order.size)
      const count = Math.min(Math.max(dom[a][0] + dom[a][1], 1), 6)
      const template = TEMPLATES[count]
      const placed = nbrs[a].filter(([b]) => pos[b] !== null).map(([b]) => b)
      const pa = parent[a]
      if (pa !== null && placed.includes(pa)) {
        placed.splice(placed.indexOf(pa), 1)
        placed.unshift(pa)
      }
      let frameT: [V3, V3, V3]
      let frameW: [V3, V3, V3]
      if (!placed.length) {
        frameT = frameW = [[1.0, 0, 0], [0, 1.0, 0], [0, 0, 1.0]]
      } else {
        const u = unit(sub(pos[placed[0]]!, pos[a]!))
        let target1: V3
        if (placed.length > 1) {
          target1 = perp(sub(pos[placed[1]]!, pos[a]!), u)
        } else {
          const grand = nbrs[placed[0]].filter(([g]) => g !== a && pos[g] !== null).map(([g]) => pos[g]!)
          target1 = grand.length ? mul(perp(sub(grand[0], pos[placed[0]]!), u), -1.0) : [0.0, 0.0, 0.0]
        }
        if (dot(target1, target1) < 1e-12) target1 = anyPerp(u)
        const t0 = unit(template[0])
        // the first slot NOT along the first (linear and octahedral
        // templates put slot 1 opposite slot 0)
        let t1: V3 | null = null
        for (const t of template.slice(1)) {
          const p = perp(t, t0)
          if (dot(p, p) > 1e-6) { t1 = unit(p); break }
        }
        if (t1 === null) t1 = anyPerp(t0)
        frameT = [t0, t1, cross(t0, t1)]
        const w1 = unit(target1)
        frameW = [u, w1, cross(u, w1)]
      }
      const slots: V3[] = template.map(t => {
        const c = frameT.map(e => dot(t, e))
        return [0, 1, 2].map(j => pySum([0, 1, 2].map(k => c[k] * frameW[k][j]))) as V3
      })
      let free = slots.slice(placed.length)
      if (dom[a][1]) {
        const cut = free.slice(0, Math.max(free.length - dom[a][1], 0))
        free = cut.length ? cut : free
      }
      for (const [b, o] of nbrs[a]) {
        if (pos[b] !== null) continue
        const d = free.length ? free.shift()! : anyPerp(slots[0])
        const L = bondLength(atoms[a].element, atoms[b].element, o)
        pos[b] = add(pos[a]!, mul(d, L))
        parent[b] = a
        queue.push(b)
        reachRings(b, a, queue)
      }
    }
    const members = [...order.entries()].filter(([, k]) => k >= componentStart).map(([x]) => x)
    offset = Math.max(...members.map(x => pos[x]![0])) + 4.0
  }
  return relax(atoms, bonds, nbrs, dom, pos as V3[], rings)
}

function relax(atoms: SAtom[], bonds: SBond[], nbrs: Nbrs, dom: [number, number][], pos0: V3[], rings: number[][], iters = 800): V3[] {
  const n = atoms.length
  const pos = pos0.map(p => [p[0], p[1], p[2]])
  for (let k = 0; k < n; k++) {                // break exact overlaps
    const p = pos[k]
    p[0] += 1e-4 * Math.sin(k * 1.7)
    p[1] += 1e-4 * Math.cos(k * 2.3)
    p[2] += 1e-4 * Math.sin(k * 0.9)
  }
  const inSmallRing = new Set(rings.filter(r => r.length <= 5).flat())
  // a 3- or 4-ring's own angle (60 / 90 degrees)
  const tight = new Map<string, number>()
  for (const r of rings) {
    if (r.length <= 4) {
      for (let k = 0; k < r.length; k++) {
        const p = r[(k - 1 + r.length) % r.length]
        const q = r[(k + 1) % r.length]
        tight.set(`${r[k]}|${Math.min(p, q)}|${Math.max(p, q)}`, r.length === 3 ? 60.0 : 88.0)
      }
    }
  }
  const pairKey = (x: number, y: number) => `${Math.min(x, y)}|${Math.max(x, y)}`
  const bonded = new Set(bonds.map(([x, y]) => pairKey(x, y)))
  // (i, j, target, weight, floor)
  const terms: [number, number, number, number, boolean][] = []
  for (const [x, y, o] of bonds) terms.push([x, y, bondLength(atoms[x].element, atoms[y].element, o), 1.0, false])
  const pair13 = new Set<string>()
  for (let a = 0; a < n; a++) {
    const count = dom[a][0] + dom[a][1]
    const nb = nbrs[a].map(([b]) => b)
    for (let ii = 0; ii < nb.length; ii++) {
      for (let jj = ii + 1; jj < nb.length; jj++) {
        const b = nb[ii]
        const c = nb[jj]
        const ringAngle = tight.get(`${a}|${Math.min(b, c)}|${Math.max(b, c)}`)
        if (bonded.has(pairKey(b, c))) continue       // a 3-ring's own bond
        let theta: number
        if (ringAngle !== undefined) theta = ringAngle
        else if (count >= 5) {                           // read off the template
          const va = sub(pos[b] as V3, pos[a] as V3)
          const vb = sub(pos[c] as V3, pos[a] as V3)
          const cosv = dot(va, vb) / Math.sqrt(dot(va, va) * dot(vb, vb))
          theta = Math.acos(Math.max(-1.0, Math.min(1.0, cosv))) * DEG
        } else theta = idealAngle(dom[a][0], dom[a][1])
        const la = bondLength(atoms[a].element, atoms[b].element, orderOf(nbrs[a], b, 1.0))
        const lc = bondLength(atoms[a].element, atoms[c].element, orderOf(nbrs[a], c, 1.0))
        const t = Math.sqrt(la * la + lc * lc - 2 * la * lc * Math.cos(theta * RAD))
        const w = ringAngle !== undefined ? 1.0 : inSmallRing.has(a) ? 0.3 : 0.6
        terms.push([b, c, t, w, false])
        pair13.add(pairKey(b, c))
      }
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const key = `${i}|${j}`
      if (bonded.has(key) || pair13.has(key)) continue
      terms.push([i, j, 0.72 * (smilesVdw(atoms[i].element) + smilesVdw(atoms[j].element)), 0.3, true])
    }
  }
  const step = 0.12
  for (let it = 0; it < iters; it++) {
    const grad = pos.map(() => [0.0, 0.0, 0.0])
    let worst = 0.0
    for (const [i, j, t, w, isFloor] of terms) {
      const pi = pos[i]
      const pj = pos[j]
      const dx = pi[0] - pj[0]
      const dy = pi[1] - pj[1]
      const dz = pi[2] - pj[2]
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9
      if (isFloor && d >= t) continue
      const err = d - t
      worst = Math.max(worst, Math.abs(err))
      const f = w * err / d
      const gi = grad[i]
      const gj = grad[j]
      gi[0] += f * dx
      gi[1] += f * dy
      gi[2] += f * dz
      gj[0] -= f * dx
      gj[1] -= f * dy
      gj[2] -= f * dz
    }
    if (worst < 2e-4) break
    for (let k = 0; k < n; k++) {
      const p = pos[k]
      const g = grad[k]
      const gl = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2])
      const s = gl * step <= 0.15 ? step : 0.15 / gl
      p[0] -= s * g[0]
      p[1] -= s * g[1]
      p[2] -= s * g[2]
    }
  }
  const cx = [0, 1, 2].map(c => pySum(pos.map(p => p[c])) / n)
  return pos.map(p => [p[0] - cx[0], p[1] - cx[1], p[2] - cx[2]] as V3)
}

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

// How far a shape is from sound: the worst relative bond-length error
// plus a penalty per non-bonded pair closer than 0.85 × covalent radii.
export function strain(atoms: SAtom[], bonds: SBond[], coords: V3[]): number {
  let worst = 0.0
  for (const [x, y, o] of bonds) {
    const want = bondLength(atoms[x].element, atoms[y].element, o)
    worst = Math.max(worst, Math.abs(dist(coords[x], coords[y]) / want - 1))
  }
  const bonded = new Set(bonds.map(([x, y]) => `${Math.min(x, y)}|${Math.max(x, y)}`))
  let clashes = 0
  for (let i = 0; i < coords.length; i++) {
    const ri = covalentRadius(atoms[i].element)
    for (let j = i + 1; j < coords.length; j++) {
      if (bonded.has(`${i}|${j}`)) continue
      if (dist(coords[i], coords[j]) <= 0.85 * (ri + covalentRadius(atoms[j].element))) clashes += 1
    }
  }
  return worst + 0.1 * clashes
}

const SOUND = 0.05
const RETRIES = 8

// The least strained of a few embeddings, each started from another
// heavy atom; most molecules stop at the first try.
export function bestEmbedding(atoms: SAtom[], bonds: SBond[]): V3[] {
  let coords = embed(atoms, bonds)
  let score = strain(atoms, bonds, coords)
  if (score <= SOUND) return coords
  const heavy = atoms.map((a, k) => (a.element !== 'H' ? k : -1)).filter(k => k >= 0)
  const step = Math.max(1, Math.floor(heavy.length / RETRIES))
  const starts: number[] = []
  for (let k = step; k < heavy.length && starts.length < RETRIES; k += step) starts.push(heavy[k])
  for (const st of starts) {
    const trial = embed(atoms, bonds, st)
    const s = strain(atoms, bonds, trial)
    if (s < score) { coords = trial; score = s }
    if (score <= SOUND) break
  }
  return coords
}

const cache = new Map<string, { atoms: [string, number, number, number][], bonds: SBond[], charges: number[] }>()

function built(smiles: string) {
  const hit = cache.get(smiles)
  if (hit) return hit
  const [a0, b0] = parseSmiles(smiles)
  const [atoms, bonds] = addHydrogens(a0, b0)
  if (atoms.length > MAX_ATOMS) throw new SmilesError(`${atoms.length} atoms: the builder takes up to ${MAX_ATOMS}.`)
  const coords = bestEmbedding(atoms, bonds)
  const out = {
    atoms: atoms.map((a, k) => [a.element, ...coords[k]] as [string, number, number, number]),
    bonds,
    charges: atoms.map(a => a.charge),
  }
  if (cache.size > 512) cache.clear()
  cache.set(smiles, out)
  return out
}

// A 3D molecule from SMILES (cached); SmilesError on bad input.
export function fromSmiles(smiles: string, name = '', key = '', category = ''): Compound {
  const s = smiles.trim()
  const b = built(s)
  return {
    name: name || smiles, smiles: s,
    atoms: b.atoms.map(a => [...a] as [string, number, number, number]),
    bonds: b.bonds.map(x => [...x] as SBond), charges: [...b.charges], key, category,
  }
}

// {element: count} of a plain formula ("C6H12O6", "Ca(OH)2",
// "CuSO4·5H2O"); a trailing charge or phase is ignored.
export function formulaCounts(text: string): Record<string, number> {
  let body = text.trim().replace(/\((aq|s|l|g)\)$/, '')
  body = body.replace(/\s*\^?\d*[+-]$/, '')
  const total: Record<string, number> = {}
  for (const part of body.split(/[·*.]/)) {
    const m = /^(\d*)(.*)$/s.exec(part)!
    const mult = m[1] ? parseInt(m[1], 10) : 1
    for (const [el, k] of Object.entries(parseGroup(m[2]))) total[el] = (total[el] ?? 0) + k * mult
  }
  if (!Object.keys(total).length) throw new SmilesError(`'${text}' is not a formula.`)
  return total
}

function parseGroup(text: string): Record<string, number> {
  const stack: Record<string, number>[] = [{}]
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (ch === '(' || ch === '[') {
      stack.push({})
      i += 1
    } else if (ch === ')' || ch === ']') {
      if (stack.length === 1) throw new SmilesError(`Unbalanced brackets in '${text}'.`)
      const group = stack.pop()!
      const m = /^\d+/.exec(text.slice(i + 1))
      const k = m ? parseInt(m[0], 10) : 1
      i += 1 + (m ? m[0].length : 0)
      const top = stack[stack.length - 1]
      for (const [el, c] of Object.entries(group)) top[el] = (top[el] ?? 0) + c * k
    } else {
      const m = /^([A-Z][a-z]?)(\d*)/.exec(text.slice(i))
      if (!m || !isElement(m[1])) throw new SmilesError(`Cannot read '${text.slice(i)}' as a formula.`)
      const c = m[2] ? parseInt(m[2], 10) : 1
      const top = stack[stack.length - 1]
      top[m[1]] = (top[m[1]] ?? 0) + c
      i += m[0].length
    }
  }
  if (stack.length !== 1) throw new SmilesError(`Unbalanced brackets in '${text}'.`)
  return stack[0]
}

// Hill formula of a SMILES without building 3D.
export function formulaOf(text: string): string {
  const [a0, b0] = parseSmiles(text.trim())
  const [atoms] = addHydrogens(a0, b0)
  const counts: Record<string, number> = {}
  for (const a of atoms) counts[a.element] = (counts[a.element] ?? 0) + 1
  return hillFormula(counts, atoms.reduce((s, a) => s + a.charge, 0))
}
