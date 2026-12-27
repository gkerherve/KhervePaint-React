// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Shapes joined, cut out of each other, crossed. The outlines are cut
// wherever they meet; a piece stays when the result lies on one side of it
// only, and the pieces are strung together again. A piece remembers which
// curve it came from, so curves stay curves.
import type { Cmd } from './paintGeom.ts'

export type BoolOp = 'unite' | 'cutout' | 'intersect' | 'exclude'
type P = [number, number]
// The first shape is the one cut into; each is outlines filled even-odd,
// and lies where any of its parts does.
export type Region = Cmd[][]

const GRID = 512
const snap = (v: number) => Math.round(v * GRID) / GRID
interface Curve { p: P[] }                                   // 2 points: a line, 4: a Bézier
interface Piece { a: P; b: P; curve: number; t0: number; t1: number; part: number }

const bez = (p: P[], t: number): P => {
  if (p.length === 2) return [p[0][0] + (p[1][0] - p[0][0]) * t, p[0][1] + (p[1][1] - p[0][1]) * t]
  const u = 1 - t, [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
  return [a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0], a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1]]
}
const mid = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
// The part of a curve between two of its parameters.
function cut(p: P[], t0: number, t1: number): P[] {
  const left = (q: P[], t: number): [P[], P[]] => {
    const a = mid(q[0], q[1], t), b = mid(q[1], q[2], t), c = mid(q[2], q[3], t), d = mid(a, b, t), e = mid(b, c, t), f = mid(d, e, t)
    return [[q[0], a, d, f], [f, e, c, q[3]]]
  }
  if (t0 > t1) return cut(p, t1, t0).reverse()
  const [, rest] = left(p, t0)
  return t0 >= 1 ? rest : left(rest, (t1 - t0) / (1 - t0))[0]
}

function pieces(regions: Region[], tol: number): { curves: Curve[], list: Piece[], parts: { region: number }[] } {
  const curves: Curve[] = [], list: Piece[] = [], parts: { region: number }[] = []
  const add = (p: P[], part: number) => {
    const k = curves.push({ p }) - 1
    let n = 1
    if (p.length === 4) {
      const d = Math.max(Math.hypot(p[0][0] - 2 * p[1][0] + p[2][0], p[0][1] - 2 * p[1][1] + p[2][1]), Math.hypot(p[1][0] - 2 * p[2][0] + p[3][0], p[1][1] - 2 * p[2][1] + p[3][1]))
      n = Math.max(1, Math.min(64, Math.ceil(Math.sqrt(0.75 * d / tol))))
    }
    let a = bez(p, 0).map(snap) as P
    for (let i = 1, t0 = 0; i <= n; i++) {
      const b = bez(p, i / n).map(snap) as P
      if (a[0] !== b[0] || a[1] !== b[1]) { list.push({ a, b, curve: k, t0, t1: i / n, part }); a = b; t0 = i / n }
    }
  }
  regions.forEach((region, r) => {
    for (const cmds of region) {
      const part = parts.push({ region: r }) - 1
      let start: P | null = null, at: P = [0, 0]
      const close = () => { if (start && (start[0] !== at[0] || start[1] !== at[1])) add([at, start], part) }
      for (const c of cmds) {
        if (c[0] === 'M') { close(); at = [c[1], c[2]]; start = at }
        else if (c[0] === 'L') { const to: P = [c[1], c[2]]; if (to[0] !== at[0] || to[1] !== at[1]) add([at, to], part); at = to }
        else { add([at, [c[1], c[2]], [c[3], c[4]], [c[5], c[6]]], part); at = [c[5], c[6]] }
      }
      close()
    }
  })
  return { curves, list, parts }
}

// Every piece cut where another one crosses, touches or lies along it.
function crossed(list: Piece[]): Piece[] {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (const s of list) for (const p of [s.a, s.b]) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]) }
  const size = Math.max((x1 - x0) / 80, (y1 - y0) / 80, 1e-6)
  const cells = new Map<number, number[]>()
  const cuts: P[][] = list.map(() => [])
  list.forEach((s, i) => {
    for (let x = Math.floor((Math.min(s.a[0], s.b[0]) - x0) / size); x <= Math.floor((Math.max(s.a[0], s.b[0]) - x0) / size); x++) for (let y = Math.floor((Math.min(s.a[1], s.b[1]) - y0) / size); y <= Math.floor((Math.max(s.a[1], s.b[1]) - y0) / size); y++) {
      const k = x * 1000 + y
      const cell = cells.get(k)
      if (!cell) { cells.set(k, [i]); continue }
      for (const j of cell) meet(s, list[j], cuts[i], cuts[j])
      cell.push(i)
    }
  })
  return list.flatMap((s, i) => {
    if (!cuts[i].length) return [s]
    const [dx, dy] = [s.b[0] - s.a[0], s.b[1] - s.a[1]]
    const l2 = dx * dx + dy * dy
    const at = cuts[i].map(p => ({ p, u: ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / l2 })).filter(q => q.u > 0 && q.u < 1).sort((p, q) => p.u - q.u)
    const out: Piece[] = []
    let a = s.a, t0 = s.t0
    for (const q of [...at, { p: s.b, u: 1 }]) {
      if (q.p[0] === a[0] && q.p[1] === a[1]) continue
      const t1 = s.t0 + (s.t1 - s.t0) * q.u
      out.push({ ...s, a, b: q.p, t0, t1 })
      a = q.p; t0 = t1
    }
    return out
  })
}
const same = (p: P, q: P) => p[0] === q[0] && p[1] === q[1]
function meet(s: Piece, t: Piece, cs: P[], ct: P[]): void {
  const [ax, ay, bx, by] = [s.a[0], s.a[1], s.b[0], s.b[1]]
  const [cx, cy, dx, dy] = [t.a[0], t.a[1], t.b[0], t.b[1]]
  if (Math.max(ax, bx) < Math.min(cx, dx) - 0.01 || Math.max(cx, dx) < Math.min(ax, bx) - 0.01 || Math.max(ay, by) < Math.min(cy, dy) - 0.01 || Math.max(cy, dy) < Math.min(ay, by) - 0.01) return
  // An end that lies on the other.
  const on = (p: P, a: P, b: P) => {
    const [ux, uy] = [b[0] - a[0], b[1] - a[1]]
    const l = Math.hypot(ux, uy)
    const u = ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / l
    return u > 0 && u < l && Math.abs((p[0] - a[0]) * uy - (p[1] - a[1]) * ux) / l < 1.5 / GRID
  }
  let touch = same(s.a, t.a) || same(s.a, t.b) || same(s.b, t.a) || same(s.b, t.b)
  for (const p of [t.a, t.b]) if (on(p, s.a, s.b)) { cs.push(p); touch = true }
  for (const p of [s.a, s.b]) if (on(p, t.a, t.b)) { ct.push(p); touch = true }
  if (touch) return
  const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx)
  if (!den) return
  const u = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den
  const v = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / den
  if (u <= 0 || u >= 1 || v <= 0 || v >= 1) return
  const p: P = [snap(ax + u * (bx - ax)), snap(ay + u * (by - ay))]
  cs.push(p); ct.push(p)
}

export function combine(regions: Region[], op: BoolOp): Cmd[] {
  // Curves are cut fine enough for the eye, coarser on a huge page.
  let far = 0
  for (const r of regions) for (const c of r) for (const q of c) for (let i = 1; i < q.length; i++) far = Math.max(far, Math.abs(q[i] as number))
  const { curves, list, parts } = pieces(regions, Math.max(0.04, far / 60000))
  // Snapping the crossings can make new ones: again until none is left.
  let all = list
  for (let i = 0; i < 4; i++) { const next = crossed(all); if (next.length === all.length) break; all = next }
  // Pieces that lie on each other are one.
  const once = new Map<string, { s: Piece, n: Map<number, number> }>()
  for (const s of all) {
    const flip = s.a[0] > s.b[0] || (s.a[0] === s.b[0] && s.a[1] > s.b[1])
    const key = flip ? `${s.b}|${s.a}` : `${s.a}|${s.b}`
    const e = once.get(key) ?? { s, n: new Map<number, number>() }
    e.n.set(s.part, (e.n.get(s.part) ?? 0) + 1)
    once.set(key, e)
  }
  // Rows of pieces, to count crossings quickly.
  let y0 = Infinity, y1 = -Infinity
  for (const s of all) { y0 = Math.min(y0, s.a[1], s.b[1]); y1 = Math.max(y1, s.a[1], s.b[1]) }
  const tall = Math.max((y1 - y0) / 200, 1e-6)
  const rows: Piece[][] = Array.from({ length: 202 }, () => [])
  for (const s of all) for (let r = Math.floor((Math.min(s.a[1], s.b[1]) - y0) / tall); r <= Math.floor((Math.max(s.a[1], s.b[1]) - y0) / tall); r++) rows[r].push(s)
  const inside = (x: number, y: number): boolean => {
    const odd = new Set<number>()
    for (const s of rows[Math.floor((y - y0) / tall)] ?? []) {
      if ((s.a[1] > y) === (s.b[1] > y)) continue
      if (x < s.a[0] + (y - s.a[1]) / (s.b[1] - s.a[1]) * (s.b[0] - s.a[0])) { if (odd.has(s.part)) odd.delete(s.part); else odd.add(s.part) }
    }
    const hit = new Set([...odd].map(p => parts[p].region))
    return op === 'unite' ? hit.size > 0 : op === 'intersect' ? hit.size === regions.length : op === 'exclude' ? hit.size % 2 === 1 : hit.has(0) && hit.size === 1
  }
  const from = new Map<string, Piece[]>()
  let left = 0
  for (const { s } of once.values()) {
    const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1])
    const [nx, ny] = [-(s.b[1] - s.a[1]) / l, (s.b[0] - s.a[0]) / l]
    // Not the very middle: a crossing of others could be there.
    const [mx, my] = mid(s.a, s.b, 0.4871)
    const e = Math.min(0.004, l * 0.05)
    const [p, q] = [inside(mx + nx * e, my + ny * e), inside(mx - nx * e, my - ny * e)]
    if (p === q) continue
    const d = p ? s : { ...s, a: s.b, b: s.a, t0: s.t1, t1: s.t0 }
    const k = d.a.join()
    const f = from.get(k); if (f) f.push(d); else from.set(k, [d])
    left++
  }
  const out: Cmd[] = []
  while (left > 0) {
    const [k0, f0] = [...from].find(([, f]) => f.length)!
    const loop: Piece[] = [f0.pop()!]
    left--
    while (loop.at(-1)!.b.join() !== k0) {
      const last = loop.at(-1)!
      const f = from.get(last.b.join())
      if (!f?.length) break
      // At a corner that two loops share, the sharpest turn stays in this one.
      const turn = (s: Piece) => { const [ux, uy, vx, vy] = [last.b[0] - last.a[0], last.b[1] - last.a[1], s.b[0] - s.a[0], s.b[1] - s.a[1]]; return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) }
      const i = f.length > 1 ? f.map(turn).reduce((m, v, q, a) => (v > a[m] ? q : m), 0) : 0
      loop.push(f.splice(i, 1)[0])
      left--
    }
    if (loop.at(-1)!.b.join() !== k0) continue
    out.push(...strung(loop, curves))
  }
  return out
}
function strung(loop: Piece[], curves: Curve[]): Cmd[] {
  const area = loop.reduce((s, q) => s + q.a[0] * q.b[1] - q.b[0] * q.a[1], 0) / 2
  if (Math.abs(area) < 0.05) return []
  const goes = (p: Piece, q: Piece) => p.curve === q.curve && Math.abs(p.t1 - q.t0) < 1e-9 && (p.t1 > p.t0) === (q.t1 > q.t0)
  // Start at a corner, not in the middle of a curve.
  const n = loop.length
  let s0 = loop.findIndex((q, i) => !goes(loop[(i + n - 1) % n], q))
  if (s0 < 0) s0 = 0
  const runs: Piece[] = []
  for (let i = 0; i < n; i++) {
    const q = loop[(s0 + i) % n]
    const last = runs.at(-1)
    if (last && goes(last, q)) { last.b = q.b; last.t1 = q.t1 } else runs.push({ ...q })
  }
  const out: Cmd[] = [['M', ...runs[0].a]]
  for (const r of runs) {
    const c = curves[r.curve].p
    if (c.length === 2) { out.push(['L', ...r.b]); continue }
    const [, p, q] = cut(c, r.t0, r.t1)
    out.push(['C', ...p, ...q, ...r.b])
  }
  // Two pieces of one straight line are one line.
  const slim: Cmd[] = []
  for (const c of out) {
    const a = slim.at(-2), b = slim.at(-1)
    if (c[0] === 'L' && b?.[0] === 'L' && a) {
      const [ax, ay] = a.slice(-2) as P
      const [ux, uy, vx, vy] = [b[1] - ax, b[2] - ay, c[1] - b[1], c[2] - b[2]]
      if (Math.abs(ux * vy - uy * vx) < 0.004 * Math.hypot(vx, vy) && ux * vx + uy * vy > 0) { slim[slim.length - 1] = c; continue }
    }
    slim.push(c)
  }
  return slim
}
