// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// 2D chemical drawings of a molecule graph, after khervepaint/molrepr.py:
// line-angle (skeletal), structural, Lewis, condensed and molecular
// formulas. The coordinates are a real depiction: rings as regular
// polygons fused across their shared edge, chains as a 120° zig-zag from
// one end, substituents and hydrogens in the widest free gaps.
import { textMetrics } from '../paint/paintModel.ts'
import type { SymbolSpec } from '../paint/paintSymbols.ts'
import { color as cpk, luma, mix } from './elements.ts'
import type { Atom3, Bond } from './model.ts'

export const REPR_MODES: [string, string][] = [['3d', '3D ball and stick'], ['space_filling', '3D space filling'], ['sticks', '3D sticks'],
  ['skeletal', 'Skeletal (line-angle)'], ['structural', 'Structural formula'], ['lewis', 'Lewis structure'],
  ['condensed', 'Condensed formula'], ['formula', 'Molecular formula']]
export const FLAT_MODES = ['skeletal', 'structural', 'lewis', 'condensed', 'formula']
const TEXT_MODES = ['condensed', 'formula']
const INK = '#1a1a1a'
const FONT = 'Helvetica'
const VALENCE: Record<string, number> = { H: 1, B: 3, C: 4, N: 5, O: 6, F: 7, Si: 4, P: 5, S: 6, Cl: 7, Br: 7, I: 7 }
const HALOGENS = new Set(['F', 'Cl', 'Br', 'I'])
const TAU = 2 * Math.PI
const HBOND = 0.8
type XY = [number, number]
type Adj = Map<number, number>[]
type Spec = Record<string, unknown>

export const sub = (n: number): string => (n > 1 ? String(n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[+d]) : '')

// ── text and bounds ──
export const sizeFor = (px: number) => Math.max(4, px / 1.15)
const fontOf = (size: number) => ({ family: FONT, px: size, bold: false, italic: false })
export const textSize = (t: string, size: number): XY => [textMetrics().width(t, fontOf(size)), textMetrics().lineHeight(fontOf(size))]
export const textSpec = (text: string, x: number, y: number, size: number, color = INK): Spec =>
  ({ shape: 'text', text, x, y, anchor: 'center', size, color, family: FONT })

export function specBounds(specs: Spec[]): [number, number, number, number] {
  let b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]
  const add = (x: number, y: number) => { b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] }
  for (const s of specs) {
    if (s.shape === 'text') {
      const [w, h] = textSize(String(s.text), Number(s.size))
      add(Number(s.x) - w / 2, Number(s.y) - h / 2)
      add(Number(s.x) + w / 2, Number(s.y) + h / 2)
    } else if (s.points) for (const p of s.points as XY[]) add(p[0], p[1])
    else if ('x1' in s) { add(Number(s.x1), Number(s.y1)); add(Number(s.x2), Number(s.y2)) } else {
      add(Number(s.x), Number(s.y))
      add(Number(s.x) + Number(s.w), Number(s.y) + Number(s.h))
    }
  }
  return Number.isFinite(b[0]) ? b : [0, 0, 0, 0]
}
export function shift(specs: Spec[], dx: number, dy: number): Spec[] {
  for (const s of specs) {
    if (s.points) s.points = (s.points as XY[]).map(p => [p[0] + dx, p[1] + dy])
    for (const k of ['x', 'x1', 'x2']) if (k in s) s[k] = Number(s[k]) + dx
    for (const k of ['y', 'y1', 'y2']) if (k in s) s[k] = Number(s[k]) + dy
  }
  return specs
}
export function normalize(specs: Spec[], pad = 0): { specs: Spec[], w: number, h: number } {
  const [x0, y0, x1, y1] = specBounds(specs)
  return { specs: shift(specs, pad - x0, pad - y0), w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad }
}

// ── the graph ──
function adjacency(n: number, bonds: readonly Bond[]): Adj {
  const adj: Adj = Array.from({ length: n }, () => new Map())
  for (const [i, j, o] of bonds) if (i !== j && adj[i] && adj[j]) { adj[i].set(j, o || 1); adj[j].set(i, o || 1) }
  return adj
}
function heavySet(atoms: readonly Atom3[]): Set<number> {
  const h = atoms.map((a, i) => (a[0] !== 'H' ? i : -1)).filter(i => i >= 0)
  return new Set(h.length ? h : atoms.map((_, i) => i))
}
function components(nodes: number[], adj: Adj, keep: Set<number>): number[][] {
  const seen = new Set<number>()
  const out: number[][] = []
  for (const s of nodes) {
    if (seen.has(s)) continue
    const comp: number[] = []
    const q = [s]
    seen.add(s)
    while (q.length) {
      const u = q.pop()!
      comp.push(u)
      for (const v of adj[u].keys()) if (keep.has(v) && !seen.has(v)) { seen.add(v); q.push(v) }
    }
    out.push(comp.sort((a, b) => a - b))
  }
  return out
}
function pathOf(u: number, v: number, nodes: Set<number>, adj: Adj, skip = false): number[] | null {
  const prev = new Map<number, number | null>([[u, null]])
  const q = [u]
  while (q.length) {
    const a = q.shift()!
    if (a === v) break
    for (const b of adj[a].keys()) {
      if (!nodes.has(b) || prev.has(b) || (skip && ((a === u && b === v) || (a === v && b === u)))) continue
      prev.set(b, a)
      q.push(b)
    }
  }
  if (!prev.has(v)) return null
  const out: number[] = []
  for (let a: number | null | undefined = v; a !== null && a !== undefined; a = prev.get(a)) out.push(a)
  return out.reverse()
}
const ekey = (a: number, b: number) => `${Math.min(a, b)},${Math.max(a, b)}`
// The smallest set of smallest rings, by GF(2)-independent cycles.
function ringsOf(nodes: Set<number>, adj: Adj): number[][] {
  const edges = new Map<string, [number, number]>()
  for (const i of nodes) for (const j of adj[i].keys()) if (nodes.has(j)) edges.set(ekey(i, j), [Math.min(i, j), Math.max(i, j)])
  const need = edges.size - nodes.size + components([...nodes], adj, nodes).length
  if (need <= 0) return []
  const index = new Map([...edges.keys()].map((k, i) => [k, i]))
  const seen = new Set<string>()
  const cands: number[][] = []
  for (const [u, v] of edges.values()) {
    const p = pathOf(u, v, nodes, adj, true)
    const k = p && [...p].sort((a, b) => a - b).join()
    if (p && k && !seen.has(k)) { seen.add(k); cands.push(p) }
  }
  cands.sort((a, b) => a.length - b.length)
  const basis = new Map<number, bigint>()
  const out: number[][] = []
  for (const r of cands) {
    let vec = 0n
    r.forEach((a, k) => { vec |= 1n << BigInt(index.get(ekey(a, r[(k + 1) % r.length]))!) })
    while (vec) {
      const top = vec.toString(2).length - 1
      if (!basis.has(top)) { basis.set(top, vec); out.push(r); break }
      vec ^= basis.get(top)!
    }
    if (out.length === need) break
  }
  return out
}

// ── the layout ──
const ang = (p: XY, q: XY) => Math.atan2(q[1] - p[1], q[0] - p[0])
const step = (p: XY, a: number, l = 1): XY => [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l]
const mod = (a: number) => ((a % TAU) + TAU) % TAU
const angDiff = (a: number, b: number) => Math.abs(mod(a - b + Math.PI) - Math.PI)
type Pos = Map<number, XY>

function nearest(p: XY, pos: Pos, skip: number): number {
  let d = 9
  for (const [i, q] of pos) if (i !== skip) d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1]))
  return d
}
function fillGaps(angs0: number[], k: number, avoid: number[], room: (a: number) => number): number[] {
  const angs = angs0.map(mod).sort((a, b) => a - b)
  const gaps = angs.map((a, n) => {
    const size = (n === angs.length - 1 ? angs[0] + TAU : angs[n + 1]) - a
    const inside = avoid.some(v => { const d = mod(v - a); return d > 1e-6 && d < size - 1e-6 })
    return { a, size, c: 0, eff: size * (inside ? 0.3 : 1) }
  })
  const r2 = (v: number) => Math.round(v * 100) / 100
  const key = (g: typeof gaps[0]) => [r2(g.eff / (g.c + 1)), r2(Math.min(room(g.a + g.size / (g.c + 2)), 1.5)), g.eff]
  for (let i = 0; i < k; i++) {
    let best = gaps[0]
    for (const g of gaps) { const [x, y] = [key(g), key(best)]; const d = x.findIndex((v, q) => v !== y[q]); if (d >= 0 && x[d] > y[d]) best = g }
    best.c++
  }
  return gaps.flatMap(g => Array.from({ length: g.c }, (_, i) => g.a + g.size * (i + 1) / (g.c + 1)))
}
const centreOf = (ring: number[], pos: Pos): XY => [ring.reduce((s, a) => s + pos.get(a)![0], 0) / ring.length, ring.reduce((s, a) => s + pos.get(a)![1], 0) / ring.length]
const ringDirs = (u: number, rings: number[][], pos: Pos) => rings.filter(r => r.includes(u) && r.every(a => pos.has(a))).map(r => ang(pos.get(u)!, centreOf(r, pos)))
const from = (r: number[], k: number) => [...r.slice(k), ...r.slice(0, k)]
function polygon(ring: number[], pos: Pos, c: XY, a0: number, dir: number): void {
  const R = 0.5 / Math.sin(Math.PI / ring.length)
  ring.forEach((a, k) => { if (!pos.has(a)) pos.set(a, step(c, a0 + dir * k * TAU / ring.length, R)) })
}
function placeSystem(rings: number[][], pos: Pos, anchor: number | null = null, dir = 0): void {
  const todo = [...rings]
  if (anchor !== null) todo.sort((a, b) => Number(!a.includes(anchor)) - Number(!b.includes(anchor)))
  const first = todo.shift()!
  const own: Pos = new Map()
  if (anchor === null) polygon(first, pos, [0, 0], -Math.PI / 2, 1)
  else polygon(from(first, first.indexOf(anchor)), pos, step(pos.get(anchor)!, dir, 0.5 / Math.sin(Math.PI / first.length)), dir + Math.PI, 1)
  first.forEach(a => own.set(a, pos.get(a)!))
  for (let progress = true; todo.length && progress;) {
    progress = false
    for (const ring0 of [...todo]) {
      const n = ring0.length
      const e = ring0.findIndex((a, k) => pos.has(a) && pos.has(ring0[(k + 1) % n]))
      const done = ring0.filter(a => pos.has(a))
      if (e >= 0) {
        const ring = from(ring0, e)
        const [a, b] = [pos.get(ring[0])!, pos.get(ring[1])!]
        const m: XY = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        let [nx, ny] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
        const o = [...own].filter(([i]) => i !== ring[0] && i !== ring[1]).map(q => q[1])
        const cx = o.reduce((s, p) => s + p[0], 0) / (o.length || 1), cy = o.reduce((s, p) => s + p[1], 0) / (o.length || 1)
        if (o.length && (cx - m[0]) * nx + (cy - m[1]) * ny > 0) [nx, ny] = [-nx, -ny]
        const ap = 0.5 / Math.tan(Math.PI / n)
        const c: XY = [m[0] + nx * ap, m[1] + ny * ap]
        polygon(ring, pos, c, ang(c, a), mod(ang(c, b) - ang(c, a)) < Math.PI ? 1 : -1)
      } else if (done.length === 1) {
        const c = centreOf([...own.keys()], pos)
        const out = ang(c, pos.get(done[0])!)
        polygon(from(ring0, ring0.indexOf(done[0])), pos, step(pos.get(done[0])!, out, 0.5 / Math.sin(Math.PI / n)), out + Math.PI, 1)
      } else continue
      ring0.forEach(a => own.set(a, pos.get(a)!))
      todo.splice(todo.indexOf(ring0), 1)
      progress = true
    }
  }
}
function chainEnd(comp: number[], adj: Adj, keep: Set<number>, atoms: readonly Atom3[]): number {
  const far = (s: number) => {
    const d = new Map([[s, 0]])
    const q = [s]
    while (q.length) { const u = q.shift()!; for (const v of adj[u].keys()) if (keep.has(v) && !d.has(v)) { d.set(v, d.get(u)! + 1); q.push(v) } }
    return [...d].sort((a, b) => b[1] - a[1] || Number(atoms[b[0]][0] === 'C') - Number(atoms[a[0]][0] === 'C'))[0][0]
  }
  const e1 = far(comp[0])
  const e2 = far(e1)
  return atoms[e1][0] !== 'C' && atoms[e2][0] === 'C' ? e2 : e1
}
const linear = (u: number, adj: Adj, keep: Set<number>) => {
  const o = [...adj[u]].filter(([v]) => keep.has(v)).map(q => q[1])
  return o.some(v => v >= 3) || o.filter(v => v === 2).length >= 2
}
function branch(start: number, parent: number, adj: Adj, keep: Set<number>): number {
  const seen = new Set([start, parent])
  const q = [start]
  while (q.length) { const u = q.pop()!; for (const v of adj[u].keys()) if (keep.has(v) && !seen.has(v)) { seen.add(v); q.push(v) } }
  return seen.size - 1
}

export function layout2d(atoms: readonly Atom3[], bonds: readonly Bond[], explicitH = false): Pos {
  const adj = adjacency(atoms.length, bonds)
  const keep = heavySet(atoms)
  const rings = ringsOf(keep, adj)
  const all: Pos = new Map()
  let xOff = 0
  for (const comp of components([...keep].sort((a, b) => a - b), adj, keep)) {
    const pos: Pos = new Map()
    const mine = rings.filter(r => comp.includes(r[0]))
    let systems: number[][][] = []
    for (const r of mine) {
      const hit = systems.filter(s => s.some(q => q.some(a => r.includes(a))))
      systems = [...systems.filter(s => !hit.includes(s)), [r, ...hit.flat()]]
    }
    const sysOf = (a: number) => systems.find(s => s.some(r => r.includes(a)))
    const placed = new Set<number[][]>()
    const turn = new Map<number, number>()
    let queue: number[]
    if (systems.length) {
      const s0 = [...systems].sort((a, b) => new Set(b.flat()).size - new Set(a.flat()).size)[0]
      placeSystem(s0, pos)
      placed.add(s0)
      queue = comp.filter(a => pos.has(a))
    } else { const root = chainEnd(comp, adj, keep, atoms); pos.set(root, [0, 0]); queue = [root] }
    while (queue.length) {
      const u = queue.shift()!
      const kids = [...adj[u].keys()].filter(v => keep.has(v) && !pos.has(v))
      if (!kids.length) continue
      for (const [v, a] of kidDirections(u, kids, atoms, adj, keep, pos, turn, rings)) {
        if (pos.has(v)) continue
        pos.set(v, step(pos.get(u)!, a))
        const s = sysOf(v)
        queue.push(v)
        if (s && !placed.has(s)) {
          const before = new Set(pos.keys())
          placeSystem(s, pos, v, a)
          placed.add(s)
          queue.push(...[...pos.keys()].filter(x => !before.has(x)))
        }
      }
    }
    if (!mine.length) straighten(comp, pos)
    if (explicitH) hydrogens(comp, adj, keep, pos, rings)
    const xs = [...pos.values()].map(p => p[0]), ys = [...pos.values()].map(p => p[1])
    const dx = xOff - Math.min(...xs), dy = -(Math.min(...ys) + Math.max(...ys)) / 2
    for (const [a, p] of pos) all.set(a, [p[0] + dx, p[1] + dy])
    xOff = Math.max(...xs) + dx + 1.4
  }
  return all
}
function kidDirections(u: number, kids0: number[], atoms: readonly Atom3[], adj: Adj, keep: Set<number>, pos: Pos, turn: Map<number, number>, rings: number[][]): [number, number][] {
  const P = pos.get(u)!
  const angs = [...adj[u].keys()].filter(v => keep.has(v) && pos.has(v)).map(v => ang(P, pos.get(v)!))
  const lin = linear(u, adj, keep)
  const kids = [...kids0].sort((a, b) => branch(b, u, adj, keep) - branch(a, u, adj, keep) || Number(atoms[a][0] !== 'C') - Number(atoms[b][0] !== 'C') || adj[u].get(a)! - adj[u].get(b)!)
  const k = kids.length
  if (!angs.length) {
    if (k === 1) { turn.set(kids[0], -1); return [[kids[0], -Math.PI / 6]] }
    return kids.map((v, i) => [v, (lin ? 0 : -Math.PI / 6) + TAU * i / k])
  }
  if (angs.length === 1) {
    const fwd = angs[0] + Math.PI
    if (lin) return kids.map((v, i) => [v, fwd + i * Math.PI / 2])
    const s = -(turn.get(u) ?? 1)
    if (k === 1) {
      let best: [number, number, number] | null = null
      for (const sign of [s, -s]) {
        const a = fwd + sign * Math.PI / 3
        const room = nearest(step(P, a), pos, u)
        if (!best || room > best[2] + 0.25) best = [sign, a, room]
        if (room > 0.8) break
      }
      turn.set(kids[0], best![0])
      return [[kids[0], best![1]]]
    }
    if (k === 2) { turn.set(kids[0], s); turn.set(kids[1], -s); return [[kids[0], fwd + s * Math.PI / 3], [kids[1], fwd - s * Math.PI / 3]] }
    if (k === 3) { turn.set(kids[0], turn.get(u) ?? 1); return [[kids[0], fwd], [kids[1], fwd + Math.PI / 2], [kids[2], fwd - Math.PI / 2]] }
  }
  const dirs = fillGaps(angs, k, ringDirs(u, rings, pos), a => nearest(step(P, a), pos, u))
  return kids.map((v, i) => [v, dirs[i]])
}
function straighten(comp: number[], pos: Pos): void {
  const pts = comp.map(a => pos.get(a)!)
  let far: [XY, XY] = [pts[0], pts[0]]
  let d = 0
  for (const p of pts) for (const q of pts) { const l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (l > d) { d = l; far = [p, q] } }
  if (!d) return
  const a = ang(...far)
  const [ux, uy] = [Math.cos(a), Math.sin(a)]
  const [ox, oy] = far[0]
  if (pts.some(p => Math.abs((p[0] - ox) * uy - (p[1] - oy) * ux) > 1e-6)) return
  for (const n of comp) { const [x, y] = pos.get(n)!; pos.set(n, [(x - ox) * ux + (y - oy) * uy, 0]) }
}
function hydrogens(comp: number[], adj: Adj, keep: Set<number>, pos: Pos, rings: number[][]): void {
  const hs = (u: number) => [...adj[u].keys()].filter(v => !keep.has(v))
  for (const u of [...comp].sort((a, b) => hs(b).length - hs(a).length)) {
    const hn = hs(u)
    if (!hn.length) continue
    const angs = [...adj[u].keys()].filter(v => keep.has(v)).map(v => ang(pos.get(u)!, pos.get(v)!))
    const k = hn.length
    const dirs = angs.length ? fillGaps(angs, k, ringDirs(u, rings, pos), a => nearest(step(pos.get(u)!, a, HBOND), pos, u))
      : ({ 1: [0], 2: [5 * Math.PI / 6, Math.PI / 6], 3: [Math.PI, 0, Math.PI / 2] } as Record<number, number[]>)[k] ?? hn.map((_, i) => TAU * i / k)
    hn.forEach((v, i) => pos.set(v, step(pos.get(u)!, dirs[i], HBOND)))
  }
}

// ── drawing ──
const labelColor = (el: string) => { if (el === 'C' || el === 'H') return INK; const c = cpk(el); return luma(c) > 0.5 ? mix(c, '#000000', 0.45) : c }

function hSide(i: number, pos: Pos, adj: Adj, keep: Set<number>, el: string): string {
  const angs = [...adj[i].keys()].filter(j => keep.has(j) && pos.has(j)).map(j => ang(pos.get(i)!, pos.get(j)!))
  if (!angs.length) return el === 'O' || el === 'S' || HALOGENS.has(el) ? 'left' : 'right'
  const sides: [string, number][] = [['right', 0], ['left', Math.PI], ['below', Math.PI / 2], ['above', -Math.PI / 2]]
  const room = sides.map(([s, a]): [string, number] => [s, Math.min(...angs.map(b => angDiff(a, b)))])
  return (room.find(r => r[1] >= 75 * Math.PI / 180) ?? room.sort((a, b) => b[1] - a[1])[0])[0]
}

function draw(mode: string, atoms: readonly Atom3[], bonds: readonly Bond[], pos: Pos, unit: number): Spec[] {
  const adj = adjacency(atoms.length, bonds)
  const keep = heavySet(atoms)
  const skeletal = mode === 'skeletal'
  const size = sizeFor(unit * 0.6)
  const fh = textSize('X', size)[1]
  const adv = (t: string) => textSize(t, size)[0]
  const lw = Math.max(1, unit * 0.045)
  const dbl = unit * 0.17
  const P: Pos = new Map([...pos].map(([i, [x, y]]) => [i, [x * unit, y * unit]]))
  const labels = new Map<number, number>()
  const heavy = [...pos.keys()].filter(i => keep.has(i))
  for (const i of skeletal ? heavy : P.keys()) {
    if (!skeletal) { labels.set(i, 0); continue }
    const nb = [...adj[i].keys()].filter(j => keep.has(j))
    if (atoms[i][0] !== 'C' || !nb.length || heavy.length <= 2 || (nb.length === 2 && nb.every(j => adj[i].get(j) === 2))) labels.set(i, adj[i].size - nb.length)
  }
  const radius = new Map([...labels.keys()].map(i => [i, Math.max(0.5 * adv(atoms[i][0]) + 0.12 * fh, 0.36 * fh)]))
  const centres = new Map<string, XY>()
  if (skeletal) for (const r of ringsOf(keep, adj).reverse()) r.forEach((a, k) => centres.set(ekey(a, r[(k + 1) % r.length]), centreOf(r, P)))
  const specs: Spec[] = []
  const line = (a: XY, b: XY, off = 0, shrink = 0) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const [ux, uy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    specs.push({ shape: 'line', x1: a[0] - uy * off + ux * shrink, y1: a[1] + ux * off + uy * shrink, x2: b[0] - uy * off - ux * shrink, y2: b[1] + ux * off - uy * shrink, stroke: INK, width: lw })
  }
  const side = (i: number, j: number): number => {
    const [[x1, y1], [x2, y2]] = [P.get(i)!, P.get(j)!]
    const [nx, ny] = [-(y2 - y1), x2 - x1]
    const c = centres.get(ekey(i, j))
    if (c) return (c[0] - (x1 + x2) / 2) * nx + (c[1] - (y1 + y2) / 2) * ny > 0 ? 1 : -1
    let score = 0
    for (const [a, b] of [[i, j], [j, i]]) for (const k of adj[a].keys()) if (k !== b && P.has(k)) score += (P.get(k)![0] - x1) * nx + (P.get(k)![1] - y1) * ny > 0 ? 1 : -1
    return Math.sign(score)
  }
  for (const [i, j, order] of bonds) {
    const [p, q] = [P.get(i), P.get(j)]
    if (!p || !q) continue
    const t = ang(p, q)
    const a = step(p, t, radius.get(i) ?? 0)
    const z = step(q, t, -(radius.get(j) ?? 0))
    if (order === 2) {
      const s = skeletal && !labels.has(i) && !labels.has(j) ? side(i, j) : 0
      if (s) { line(a, z); line(a, z, s * dbl, unit * 0.14) } else { line(a, z, -dbl / 2); line(a, z, dbl / 2) }
    } else if (order >= 3) for (const o of [-dbl * 0.9, 0, dbl * 0.9]) line(a, z, o)
    else line(a, z)
  }
  for (const [i, h] of labels) {
    const el = atoms[i][0]
    const col = labelColor(el)
    const [cx, cy] = P.get(i)!
    specs.push(textSpec(el, cx, cy, size, col))
    if (!h) continue
    const t = 'H' + sub(h)
    const half = (adv(el) + adv(t)) / 2
    const [hx, hy] = ({ right: [cx + half, cy], left: [cx - half, cy], below: [cx, cy + fh * 0.82], above: [cx, cy - fh * 0.82] } as Record<string, XY>)[hSide(i, pos, adj, keep, el)]
    specs.push(textSpec(t, hx, hy, size, col))
  }
  if (mode === 'lewis') {
    const dotR = Math.max(1.2, fh * 0.07)
    for (const [i, p] of P) {
      const ve = VALENCE[atoms[i][0]]
      const pairs = ve === undefined ? 0 : Math.max(0, Math.floor((ve - [...adj[i].values()].reduce((a, b) => a + b, 0)) / 2))
      const used = [...adj[i].keys()].filter(j => P.has(j)).map(j => ang(p, P.get(j)!))
      const r = (radius.get(i) ?? fh * 0.4) + dotR * 1.5
      for (let k = 0; k < pairs; k++) {
        let best = [-Math.PI / 2, -1]
        for (let d = -90; d < 270; d += 30) { const c = d * Math.PI / 180; const room = used.length ? Math.min(...used.map(u => angDiff(c, u))) : Math.PI; if (room > best[1] + 1e-9) best = [c, room] }
        used.push(best[0])
        const b = step(p, best[0], r)
        for (const s of [-1, 1]) specs.push({ shape: 'circle', x: b[0] - Math.sin(best[0]) * fh * 0.16 * s - dotR, y: b[1] + Math.cos(best[0]) * fh * 0.16 * s - dotR, w: 2 * dotR, h: 2 * dotR, stroke: 'none', fill: INK })
      }
    }
  }
  return specs
}

// ── formulas ──
const count = (els: string[]) => { const m = new Map<string, number>(); for (const e of els) m.set(e, (m.get(e) ?? 0) + 1); return m }
export function molecularFormula(atoms: readonly Atom3[]): string {
  const c = count(atoms.map(a => a[0]))
  const order = c.has('C') ? ['C', ...(c.has('H') ? ['H'] : [])] : []
  return [...order, ...[...c.keys()].filter(e => !order.includes(e)).sort()].map(e => e + sub(c.get(e)!)).join('')
}
export function condensedFormula(atoms: readonly Atom3[], bonds: readonly Bond[]): string {
  if (!atoms.length) return ''
  const adj = adjacency(atoms.length, bonds)
  const keep = heavySet(atoms)
  const el = (i: number) => atoms[i][0]
  if (atoms.every(a => a[0] === 'H') || components([...keep], adj, keep).length !== 1) return molecularFormula(atoms)
  const nb = (i: number) => [...adj[i].keys()].filter(j => keep.has(j))
  const hc = (i: number) => adj[i].size - nb(i).length
  const app = new Set([...keep].filter(i => nb(i).length === 1 && !hc(i) && (HALOGENS.has(el(i)) || (['O', 'S'].includes(el(i)) && adj[i].get(nb(i)[0]) === 2))))
  const core = new Set([...keep].filter(i => !app.has(i)))
  const carbons = (p: number[]) => p.filter(a => el(a) === 'C').length
  const deepest = (s: number, parent: number): number[] => {
    let best = [s]
    for (const v of adj[s].keys()) {
      if (!core.has(v) || v === parent) continue
      const p = [s, ...deepest(v, s)]
      if (p.length > best.length || (p.length === best.length && carbons(p) > carbons(best))) best = p
    }
    return best
  }
  const write = (path: number[], parent: number | null): string => path.map((i, k) => {
    const prev = k ? path[k - 1] : parent
    const nxt = path[k + 1]
    const [e, h] = [el(i), hc(i)]
    const tail = count([...adj[i].keys()].filter(j => app.has(j)).map(el))
    const carbonyl = e === 'C' && (tail.has('O') || tail.has('S'))
    let g = k === 0 && parent === null && h && (e !== 'C' || carbonyl)
      ? (carbonyl ? 'HC' + (h > 1 ? 'H' + sub(h - 1) : '') : 'H' + sub(h) + e) : e + (h ? 'H' + sub(h) : '')
    for (const [q, c] of tail) g += q + sub(c)
    for (const [s, c] of count([...adj[i].keys()].filter(j => core.has(j) && j !== prev && j !== nxt).map(j => write(deepest(j, i), i)))) g += `(${s})${sub(c)}`
    if (nxt !== undefined && e === 'C' && el(nxt) === 'C') g += ({ 2: '=', 3: '≡' } as Record<number, string>)[adj[i].get(nxt)!] ?? ''
    return g
  }).join('')
  const rings = ringsOf(keep, adj)
  if (rings.length) {
    const r = rings[0]
    const subs = r.flatMap(a => nb(a).filter(b => !r.includes(b)).map(b => [a, b]))
    const doubles = r.filter((a, k) => adj[a].get(r[(k + 1) % r.length]) === 2).length
    if (rings.length !== 1 || r.length !== 6 || r.some(a => el(a) !== 'C') || subs.length !== 1 || doubles !== 3 || r.some(a => a !== subs[0][0] && hc(a) !== 1)) return molecularFormula(atoms)
    return 'C₆H₅' + write(deepest(subs[0][1], subs[0][0]), subs[0][0])
  }
  if (!core.size) return molecularFormula(atoms)
  if (core.size === 1) {
    const i = [...core][0]
    if (!nb(i).length) { const hp = hc(i) ? 'H' + sub(hc(i)) : ''; return ['O', 'S'].includes(el(i)) || HALOGENS.has(el(i)) ? hp + el(i) : el(i) + hp }
  }
  if (![...core].some(i => el(i) === 'C')) return molecularFormula(atoms)
  const ends = [...core].filter(i => [...adj[i].keys()].filter(j => core.has(j)).length <= 1)
  let best: { key: number[], p: number[] } | null = null
  for (const s of ends) {
    for (const t of ends) {
      const p = s === t ? [s] : pathOf(s, t, core, adj)
      if (!p) continue
      const key = [p.length, carbons(p), Number(el(s) === 'C'), hc(s)]
      const d = best ? key.findIndex((v, k) => v !== best!.key[k]) : 0
      if (!best || (d >= 0 && key[d] > best.key[d])) best = { key, p }
    }
  }
  return best ? write(best.p, null) : molecularFormula(atoms)
}

// A drawing at `unit` px a bond, its top left at 0, 0: every molecule of a
// scheme drawn at one unit shares a bond length.
export function depict(mode: string, atoms: readonly Atom3[], bonds: readonly Bond[], unit: number): { specs: Spec[], w: number, h: number } {
  if (TEXT_MODES.includes(mode)) return normalize([textSpec(mode === 'condensed' ? condensedFormula(atoms, bonds) : molecularFormula(atoms), 0, 0, sizeFor(unit * 0.62))])
  return normalize(draw(mode, atoms, bonds, layout2d(atoms, bonds, mode !== 'skeletal'), unit), unit * 0.06)
}

// Fitted and centred in a w × h box.
export function reprSpecs(mode: string, atoms: readonly Atom3[], bonds: readonly Bond[], w: number, h: number): SymbolSpec[] {
  const m = 0.08 * Math.min(w, h)
  const trial = depict(mode, atoms, bonds, 40)
  const k = Math.min((w - 2 * m) / (trial.w || 1), (h - 2 * m) / (trial.h || 1))
  const d = depict(mode, atoms, bonds, Math.min(40 * k, 0.45 * Math.min(w, h)))
  return shift(d.specs, (w - d.w) / 2, (h - d.h) / 2) as unknown as SymbolSpec[]
}
