// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// A graph from columns of numbers: the table as it was pasted, how it is
// drawn, and the drawing as plain shapes. The group keeps all of it, so
// the graph is changed, resized and drawn again with letters of the same size.
import { makeText, textBounds } from '../paint/paintModel.ts'

export type Cell = number | string | null
export interface Column { name: string; v: Cell[] }
export type CurveKind = 'line' | 'points' | 'both' | 'bars' | 'area'
export type Mark = 'circle' | 'square' | 'triangle' | 'diamond' | 'ring'
export interface Curve { col: number; kind: CurveKind; color: string; err?: number; mark?: Mark; dash?: boolean; off?: boolean }
export interface Axis { label: string; min?: number; max?: number; log?: boolean; flip?: boolean; bare?: boolean }
export interface Plot {
  cols: Column[]
  // The column across; -1 counts the rows.
  xCol: number
  curves: Curve[]
  x: Axis
  y: Axis
  title: string
  // The frame in page px, letters and lines too.
  w: number; h: number; size: number; line: number
  family: string
  frame: 'box' | 'axes'
  grid: boolean
  ticksIn: boolean
  legend: 'none' | 'tr' | 'tl' | 'br' | 'bl'
}
// Told apart by colour-blind readers and in grey (Okabe and Ito).
export const COLORS = ['#0072b2', '#d55e00', '#009e73', '#cc79a7', '#e69f00', '#56b4e9', '#000000']

// ── the table ──
const NUM = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i
const cell = (s: string, comma: boolean): Cell => {
  const v = s.trim().replace(/^"(.*)"$/s, '$1').replaceAll('""', '"').trim().replace(/^−/, '-')
  if (!v || /^(nan|na|n\/a|null|-|--)$/i.test(v)) return null
  const n = comma ? v.replace(',', '.') : v
  return NUM.test(n) ? Number(n) : v
}
// Split at `by`, but not inside quotes.
const split = (line: string, by: string): string[] => {
  if (by === ' ') return line.trim().split(/\s+/)
  const out = ['']
  let q = false
  for (const ch of line) { if (ch === '"') q = !q; if (ch === by && !q) out.push(''); else out[out.length - 1] += ch }
  return out
}
// Columns from a spreadsheet, a CSV or a file of numbers in columns. Lines
// before the table (an instrument's notes) are left out.
export function readTable(text: string): Column[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).filter(l => l.trim() && !/^\s*[#%!]/.test(l))
  if (!lines.length) return []
  const tail = lines.slice(-Math.min(lines.length, 40))
  const same = (by: string) => { const n = tail.map(l => split(l, by).length); const top = Math.max(...n); return top > 1 ? n.filter(v => v === top).length / n.length : 0 }
  // "1,5;2,5": the comma is a decimal point there.
  const by = same('\t') > 0.5 ? '\t' : same(';') > 0.5 ? ';' : same(',') > 0.5 && !tail.every(l => /^\s*[+-]?\d+,\d+(\s+[+-]?\d+,\d+)+\s*$/.test(l)) ? ',' : same(' ') > 0.5 ? ' ' : '\n'
  const comma = by !== ',' && tail.some(l => /\d,\d/.test(l)) && !tail.some(l => /\d\.\d/.test(l))
  let rows = lines.map(l => split(l, by).map(s => cell(s, comma)))
  const wide = Math.max(...tail.map(l => split(l, by).length))
  // The table starts at the first row as wide as the rest with a number in
  // it, its names in the row above.
  const counts = Array.from({ length: wide }, (_, i) => rows.filter(r => typeof r[i] === 'number').length > rows.length * 0.4)
  const good = (r: Cell[] | undefined) => !r || (r.length >= wide - 1 && r.some(v => typeof v === 'number') && r.every((v, i) => !counts[i] || typeof v !== 'string'))
  const first = rows.findIndex((r, i) => good(r) && good(rows[i + 1]))
  let names: string[] = []
  if (first > 0 && rows[first - 1].length <= wide + 1 && rows[first - 1].every(v => typeof v !== 'number')) names = split(lines[first - 1], by).map(s => s.trim().replace(/^"(.*)"$/s, '$1'))
  if (first >= 0) rows = rows.slice(first)
  while (rows.length && rows.at(-1)!.every(v => v === null)) rows.pop()
  const cols = Array.from({ length: wide }, (_, i): Column => ({ name: names[i] ?? '', v: rows.map(r => r[i] ?? null) }))
  return cols.filter(c => c.name || c.v.some(v => v !== null))
}
// Whether a pasted text is a table of numbers.
export function isTable(text: string): boolean {
  if (!/[\t;,\n]/.test(text) || text.length > 2e7) return false
  const cols = readTable(text)
  return cols.length > 1 && cols[0].v.length > 1 && cols.filter(c => c.v.filter(v => typeof v === 'number').length > c.v.length * 0.6).length >= (cols.length > 2 ? 2 : 1)
}
export const tableText = (cols: Column[]): string => {
  const rows = Math.max(0, ...cols.map(c => c.v.length))
  const out = cols.some(c => c.name) ? [cols.map(c => c.name).join('\t')] : []
  for (let i = 0; i < rows; i++) out.push(cols.map(c => c.v[i] ?? '').join('\t'))
  return out.join('\n')
}
export const isWords = (c: Column | undefined): boolean => !!c && c.v.some(v => typeof v === 'string') && !c.v.some(v => typeof v === 'number')
const isErr = (name: string) => /^(±|\+\/-|err(or)?|s\.?d\.?|s\.?e\.?m?\.?|std|sigma|σ|unc)/i.test(name.trim())

// A first graph of a table: words across make bars, many points a line.
export function newPlot(cols: Column[], o: Pick<Plot, 'w' | 'h' | 'size' | 'line' | 'family'>): Plot {
  const xCol = cols.length > 1 ? 0 : -1
  const words = isWords(cols[xCol])
  const curves: Curve[] = []
  cols.forEach((c, i) => {
    if (i === xCol || isWords(c)) return
    if (curves.length && isErr(c.name)) { curves.at(-1)!.err ??= i; return }
    const n = c.v.filter(v => v !== null).length
    curves.push({ col: i, kind: words ? 'bars' : n > 40 ? 'line' : 'both', color: COLORS[curves.length % COLORS.length] })
  })
  const name = xCol >= 0 ? cols[xCol].name : ''
  const made: Plot = {
    ...o, cols, xCol, curves, title: '', frame: 'box', grid: false, ticksIn: true, legend: curves.length > 1 ? 'tr' : 'none',
    // Photoelectron spectra run from high to low binding energy.
    x: { label: words ? '' : name, ...(/binding energy|\bB\.?E\.?\b/i.test(name) ? { flip: true } : {}) },
    y: { label: curves.length === 1 ? cols[curves[0].col].name : '' },
  }
  if (curves.length > 1) made.legend = freeCorner(made)
  return made
}
// The corner of the frame with the fewest points, for the key.
function freeCorner(p: Plot): Plot['legend'] {
  const [x0, x1] = rangeOf(p, 'x'), [y0, y1] = rangeOf(p, 'y')
  const n = { tr: 0, tl: 0, br: 0, bl: 0 }
  const xs = p.cols[p.xCol]
  for (const c of p.curves) p.cols[c.col].v.forEach((v, i) => {
    const q = xs && !isWords(xs) ? xs.v[i] : i + 1
    if (typeof v !== 'number' || typeof q !== 'number') return
    let u = (q - x0) / (x1 - x0)
    if (p.x.flip) u = 1 - u
    const t = (v - y0) / (y1 - y0)
    const side = u > 0.5 ? 'r' : 'l'
    if (t > 0.6) n[`t${side}`]++
    // A bar stands on the bottom.
    if (t < 0.4 || c.kind === 'bars') n[`b${side}`]++
  })
  return (['tr', 'tl', 'br', 'bl'] as const).reduce((a, b) => (n[b] < n[a] ? b : a))
}

// ── numbers on an axis ──
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', SUB = '₀₁₂₃₄₅₆₇₈₉'
const digits = (s: string, set: string) => s.replace(/\d/g, d => set[+d])
// cm^-1 and H_2 as they are written.
export const pretty = (s: string): string => s.replace(/\^\{?([+-]?)(\d+)\}?/g, (_, m, d) => (m === '-' ? '⁻' : m === '+' ? '⁺' : '') + digits(d, SUP)).replace(/_\{?(\d+)\}?/g, (_, d) => digits(d, SUB))
const tenTo = (n: number) => '10' + (n < 0 ? '⁻' : '') + digits(String(Math.abs(n)), SUP)

export interface Ticks { major: number[]; minor: number[]; text: (v: number) => string; times: string }
export function ticksOf(min: number, max: number, log: boolean, want: number): Ticks {
  if (log) {
    const [a, b] = [Math.log10(min), Math.log10(max)]
    const step = Math.max(1, Math.ceil((b - a) / want))
    const major: number[] = [], minor: number[] = []
    for (let e = Math.floor(a); e <= Math.ceil(b); e++) {
      const d = 10 ** e
      if (d >= min * 0.9999 && d <= max * 1.0001) (e % step === 0 ? major : minor).push(d)
      if (step === 1) for (let m = 2; m < 10; m++) if (m * d >= min * 0.9999 && m * d <= max * 1.0001) minor.push(m * d)
    }
    // Not two powers of ten in it: the numbers between are written too.
    if (major.length < 2) return { major: [...major, ...minor.filter(v => [2, 5].includes(Math.round(v / 10 ** Math.floor(Math.log10(v) + 1e-9))))].sort((p, q) => p - q), minor, text: v => minus(String(+v.toPrecision(6))), times: '' }
    return { major, minor, text: v => tenTo(Math.round(Math.log10(v))), times: '' }
  }
  const span = max - min
  const raw = span / Math.max(1, want)
  const p = 10 ** Math.floor(Math.log10(raw))
  const m = [1, 2, 5, 10].find(k => k * p >= raw * 0.999)!
  const step = m * p
  const small = step / (m === 2 ? 4 : m === 5 ? 5 : 2) * (m === 10 ? 1 : 1)
  const list = (d: number) => { const out: number[] = []; for (let i = Math.ceil(min / d - 1e-6); i * d <= max + d * 1e-6; i++) out.push(+(i * d).toPrecision(12)); return out }
  const major = list(step)
  const top = Math.max(Math.abs(min), Math.abs(max))
  const e = top >= 1e5 || top < 1e-2 ? Math.floor(Math.log10(top) + 1e-9) : 0
  const k = 10 ** e
  const places = Math.max(0, Math.min(8, -Math.floor(Math.log10(step / k) + 1e-9)))
  return { major, minor: list(small).filter(v => !major.some(q => Math.abs(q - v) < step * 1e-6)), text: v => minus((v / k).toFixed(places)), times: e ? `×${tenTo(e)}` : '' }
}
const minus = (s: string) => s.replace(/^-(?=0(\.0*)?$)/, '').replace('-', '−')

const numbers = (c: Column | undefined) => (c?.v ?? []).filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
export const drawn = (p: Plot) => p.curves.filter(c => !c.off && p.cols[c.col])
export function rangeOf(p: Plot, which: 'x' | 'y'): [number, number] {
  const ax = p[which]
  const curves = drawn(p)
  let v: number[] = []
  const stands = curves.some(c => c.kind === 'bars' || c.kind === 'area')
  if (which === 'x') v = isWords(p.cols[p.xCol]) || p.xCol < 0 ? [1, Math.max(1, ...p.cols.map(c => c.v.length))] : numbers(p.cols[p.xCol])
  else for (const c of curves) p.cols[c.col].v.forEach((q, i) => {
    if (typeof q !== 'number') return
    const e = c.err === undefined ? 0 : p.cols[c.err]?.v[i]
    v.push(q); if (typeof e === 'number' && e) v.push(q - Math.abs(e), q + Math.abs(e))
  })
  if (ax.log) v = v.filter(q => q > 0)
  let lo = Infinity, hi = -Infinity
  for (const q of v) { if (q < lo) lo = q; if (q > hi) hi = q }
  if (lo > hi) [lo, hi] = ax.log ? [1, 10] : [0, 1]
  if (ax.log) {
    const pad = Math.max(0.03, Math.log10(hi / lo) * 0.05)
    lo /= 10 ** pad; hi *= 10 ** pad
  } else if (which === 'x') {
    const bars = curves.some(c => c.kind === 'bars')
    const n = Math.max(1, p.cols[p.xCol]?.v.length ?? hi)
    const pad = isWords(p.cols[p.xCol]) ? 0.6 : bars ? (hi - lo) / Math.max(1, n - 1) * 0.6 || 0.6 : curves.some(c => c.kind === 'points' || c.kind === 'both') ? (hi - lo) * 0.04 : 0
    lo -= pad; hi += pad
  } else {
    if (stands) { lo = Math.min(0, lo); hi = Math.max(0, hi) }
    const pad = (hi - lo) * 0.06
    if (!(stands && lo === 0)) lo -= pad
    if (!(stands && hi === 0)) hi += pad
  }
  if (lo === hi) { const d = Math.abs(lo) * 0.1 || 1; lo -= d; hi += d }
  if (ax.min !== undefined && (!ax.log || ax.min > 0)) lo = ax.min
  if (ax.max !== undefined && (!ax.log || ax.max > 0)) hi = ax.max
  if (lo > hi) [lo, hi] = [hi, lo]
  if (lo === hi) hi = lo + (Math.abs(lo) || 1)
  return [lo, hi]
}

// ── the drawing ──
type Spec = Record<string, unknown>
type P = [number, number]
export function widthOf(text: string, size: number, family: string): { w: number, h: number } {
  const r = textBounds(makeText(text, { size, family }))
  const none = textBounds(makeText('', { size, family }))
  return { w: r.w - none.w, h: r.h }
}
// The part of a segment inside the frame.
function clip(a: P, b: P, w: number, h: number): [P, P] | null {
  let t0 = 0, t1 = 1
  const d: P = [b[0] - a[0], b[1] - a[1]]
  for (const [p, q] of [[-d[0], a[0]], [d[0], w - a[0]], [-d[1], a[1]], [d[1], h - a[1]]]) {
    if (p === 0) { if (q < 0) return null; continue }
    const r = q / p
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r } else { if (r < t0) return null; if (r < t1) t1 = r }
  }
  return [[a[0] + t0 * d[0], a[1] + t0 * d[1]], [a[0] + t1 * d[0], a[1] + t1 * d[1]]]
}
// Thousands of points per width are not seen: the lowest and the highest
// of each half pixel stay.
function thin(pts: P[], w: number): P[] {
  const most = Math.max(400, Math.round(w * 2))
  if (pts.length <= most * 2) return pts
  const out: P[] = []
  for (let i = 0, n = pts.length / most * 2; i < pts.length; i += n) {
    const part = pts.slice(Math.floor(i), Math.max(Math.floor(i) + 1, Math.floor(i + n)))
    let lo = 0, hi = 0
    part.forEach((q, j) => { if (q[1] < part[lo][1]) lo = j; if (q[1] > part[hi][1]) hi = j })
    for (const j of [...new Set([0, lo, hi, part.length - 1])].sort((a, b) => a - b)) out.push(part[j])
  }
  return out
}
const r2 = (v: number) => Math.round(v * 100) / 100
const cmdsOf = (runs: P[][]) => runs.flatMap(r => r.map(([x, y], i) => [i ? 'L' : 'M', r2(x), r2(y)]))
function joined(pts: (P | null)[], w: number, h: number): P[][] {
  const runs: P[][] = []
  let run: P[] | null = null
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]]
    const s = a && b ? clip(a, b, w, h) : null
    if (!s) { run = null; continue }
    if (run && run.at(-1)![0] === s[0][0] && run.at(-1)![1] === s[0][1]) run.push(s[1])
    else runs.push(run = [s[0], s[1]])
    if (s[1][0] !== b![0] || s[1][1] !== b![1]) run = null
  }
  return runs
}
function markSpec(kind: Mark, x: number, y: number, r: number, color: string, line: number): Spec {
  if (kind === 'square') return { shape: 'rect', x: x - r * 0.88, y: y - r * 0.88, w: r * 1.76, h: r * 1.76, fill: color, stroke: 'none' }
  if (kind === 'triangle') return { shape: 'polygon', points: [[x, y - r * 1.2], [x + r * 1.05, y + r * 0.75], [x - r * 1.05, y + r * 0.75]], fill: color, stroke: 'none' }
  if (kind === 'diamond') return { shape: 'polygon', points: [[x, y - r * 1.3], [x + r * 1.05, y], [x, y + r * 1.3], [x - r * 1.05, y]], fill: color, stroke: 'none' }
  if (kind === 'ring') return { shape: 'circle', x: x - r, y: y - r, w: 2 * r, h: 2 * r, fill: '#ffffff', stroke: color, width: line }
  return { shape: 'circle', x: x - r, y: y - r, w: 2 * r, h: 2 * r, fill: color, stroke: 'none' }
}

const INK = '#1a1a1a'
export function plotSpecs(p: Plot): Spec[] {
  const { w, h, size, line, family } = p
  const out: Spec[] = []
  const [x0, x1] = rangeOf(p, 'x'), [y0, y1] = rangeOf(p, 'y')
  const scale = (ax: Axis, a: number, b: number, len: number) => {
    const f = ax.log ? Math.log10 : (v: number) => v
    const [fa, fb] = [f(a), f(b)]
    return (v: number) => { const t = (f(v) - fa) / (fb - fa) * len; return ax.flip ? len - t : t }
  }
  const X = scale(p.x, x0, x1, w)
  const yUp = scale(p.y, y0, y1, h)
  const Y = (v: number) => h - yUp(v)
  const xc = p.cols[p.xCol]
  const words = isWords(xc)
  const tx: Ticks = words ? { major: xc.v.map((_, i) => i + 1), minor: [], text: v => String(xc.v[v - 1] ?? ''), times: '' } : ticksOf(x0, x1, !!p.x.log, Math.max(3, Math.round(w / (size * 4.5))))
  const ty = ticksOf(y0, y1, !!p.y.log, Math.max(3, Math.round(h / (size * 2.6))))
  const text = (t: string, x: number, y: number, o: Spec = {}) => { if (t) out.push({ shape: 'text', text: t, x, y, size, family, stroke: INK, anchor: 'center', ...o }) }
  const thinLine = line * 0.75

  if (p.grid) {
    const g = [...(words ? [] : tx.major.map((v): P[] => [[X(v), 0], [X(v), h]])), ...ty.major.map((v): P[] => [[0, Y(v)], [w, Y(v)]])]
    if (g.length) out.push({ shape: 'path', cmds: cmdsOf(g), stroke: '#d9d9d9', width: line * 0.5 })
  }
  // ── the curves ──
  const curves = drawn(p)
  const at = (i: number): number | null => { const v = xc && !words ? xc.v[i] : i + 1; return typeof v === 'number' && (!p.x.log || v > 0) ? X(v) : null }
  const yat = (v: Cell): number | null => (typeof v === 'number' && (!p.y.log || v > 0) ? Y(v) : null)
  const floor = Math.max(0, Math.min(h, p.y.log ? (p.y.flip ? 0 : h) : Y(Math.max(y0, Math.min(y1, 0)))))
  const inside = ([x, y]: P) => x >= -0.01 && x <= w + 0.01 && y >= -0.01 && y <= h + 0.01
  const bars = curves.filter(c => c.kind === 'bars')
  const xs = Array.from({ length: Math.max(0, ...p.cols.map(c => c.v.length)) }, (_, i) => at(i))
  const sorted = [...new Set(xs.filter((v): v is number => v !== null))].sort((a, b) => a - b)
  let gap = Infinity
  for (let i = 1; i < sorted.length; i++) gap = Math.min(gap, sorted[i] - sorted[i - 1])
  if (!Number.isFinite(gap)) gap = w / 3
  const bw = Math.max(0.5, gap * 0.76 / Math.max(1, bars.length))
  for (const c of curves) {
    const v = p.cols[c.col].v
    const shift = c.kind === 'bars' ? (bars.indexOf(c) - (bars.length - 1) / 2) * bw : 0
    const pts = xs.map((x, i): P | null => { const y = yat(v[i]); return x === null || y === null ? null : [x + shift, y] })
    const solid = pts.filter((q): q is P => !!q)
    if (c.kind === 'bars') {
      for (const [x, y] of solid) {
        const [l, r] = [Math.max(0, x - bw * 0.46), Math.min(w, x + bw * 0.46)]
        const [t, b] = [Math.max(0, Math.min(y, floor)), Math.min(h, Math.max(y, floor))]
        if (r > l && b > t) out.push({ shape: 'rect', x: l, y: t, w: r - l, h: b - t, fill: c.color, stroke: 'none' })
      }
    }
    if (c.kind === 'area' && solid.length > 1) {
      for (const run of joined(thin(solid, w), w, h)) out.push({ shape: 'path', cmds: [...cmdsOf([run]), ['L', r2(run.at(-1)![0]), r2(floor)], ['L', r2(run[0][0]), r2(floor)], ['Z']], fill: c.color, stroke: 'none', opacity: 0.3 })
    }
    if (c.kind !== 'bars' && c.kind !== 'points') {
      const runs = joined(pts.length > 800 ? thin(solid, w) : pts, w, h)
      if (runs.length) out.push({ shape: 'path', cmds: cmdsOf(runs), stroke: c.color, width: line * 1.4, ...(c.dash ? { dash: 'dash' } : {}) })
    }
    const e = c.err === undefined ? null : p.cols[c.err]?.v
    if (e) {
      const cap = size * 0.22
      const runs: P[][] = []
      pts.forEach((q, i) => {
        const [m, d] = [v[i], e[i]]
        if (!q || typeof m !== 'number' || typeof d !== 'number' || !d || q[0] < 0 || q[0] > w) return
        const lo = yat(m - Math.abs(d)) ?? (p.y.flip ? 0 : h), hi = Y(m + Math.abs(d))
        const s = clip([q[0], lo], [q[0], hi], w, h)
        if (!s) return
        runs.push(s)
        for (const y of [lo, hi]) if (y >= 0 && y <= h) runs.push([[Math.max(0, q[0] - cap), y], [Math.min(w, q[0] + cap), y]])
      })
      if (runs.length) out.push({ shape: 'path', cmds: cmdsOf(runs), stroke: c.kind === 'bars' ? INK : c.color, width: thinLine })
    }
    if (c.kind === 'points' || c.kind === 'both') {
      const r = size * (solid.length > 200 ? 0.13 : 0.24)
      for (const q of solid.length > 3000 ? thin(solid, w) : solid) if (inside(q)) out.push(markSpec(c.mark ?? 'circle', q[0], q[1], r, c.color, thinLine))
    }
  }
  // ── the frame, its ticks and numbers ──
  const T = size * 0.42 * (p.ticksIn ? -1 : 1)
  const marks: P[][] = []
  const sides = p.frame === 'box' && p.ticksIn
  for (const [list, len] of [[tx.major, T], [tx.minor, T * 0.55]] as const) for (const v of p.x.bare || (words && p.ticksIn) ? [] : list) { const x = X(v); marks.push([[x, h], [x, h + len]]); if (sides) marks.push([[x, 0], [x, -len]]) }
  for (const [list, len] of [[ty.major, T], [ty.minor, T * 0.55]] as const) for (const v of p.y.bare ? [] : list) { const y = Y(v); marks.push([[0, y], [-len, y]]); if (sides) marks.push([[w, y], [w + len, y]]) }
  const border = p.frame === 'box' ? [['M', 0, 0], ['L', w, 0], ['L', w, h], ['L', 0, h], ['L', 0, 0], ['Z']] : [['M', 0, 0], ['L', 0, h], ['L', w, h]]
  out.push({ shape: 'path', cmds: border, stroke: INK, width: line })
  if (marks.length) out.push({ shape: 'path', cmds: cmdsOf(marks), stroke: INK, width: thinLine })
  const gapT = Math.max(0, T) + size * 0.35
  let under = h + gapT
  if (!p.x.bare) {
    const names = tx.major.map(v => pretty(tx.text(v)))
    const widths = names.map(n => widthOf(n, size, family))
    const room = tx.major.length > 1 ? Math.abs(X(tx.major[1]) - X(tx.major[0])) : w
    const tall = Math.max(0, ...widths.map(q => q.h))
    // Long names are written slanted.
    const slant = words && Math.max(0, ...widths.map(q => q.w)) > room * 0.95
    tx.major.forEach((v, i) => {
      const q = widths[i]
      if (slant) text(names[i], X(v) - q.w * 0.354 + size * 0.2, under + q.w * 0.354 + size * 0.35, { rotation: -45 })
      else if (words || i % Math.max(1, Math.ceil(Math.max(...widths.map(k => k.w)) * 1.15 / Math.max(1, room))) === 0) text(names[i], X(v), under + size * 0.5)
    })
    under += slant ? Math.max(...widths.map(q => q.w)) * 0.707 + size * 1.1 : tall * 0.85
  }
  const with10 = (label: string, times: string) => [pretty(label), times && `(${times})`].filter(Boolean).join(' ')
  text(with10(p.x.label, p.x.bare ? '' : tx.times), w / 2, under + size * 0.65)
  let left = -gapT
  if (!p.y.bare) {
    let most = 0
    for (const v of ty.major) { const t = ty.text(v); const q = widthOf(t, size, family); most = Math.max(most, q.w); text(t, left - q.w / 2, Y(v)) }
    left -= most
  }
  text(with10(p.y.label, p.y.bare ? '' : ty.times), left - size * 0.85, h / 2, { rotation: -90 })
  text(pretty(p.title), w / 2, -size * 1.0, { bold: true })
  // ── which is which ──
  if (p.legend !== 'none' && curves.length) {
    const names = curves.map(c => pretty(p.cols[c.col].name || `Column ${c.col + 1}`))
    const row = size * 1.35, key = size * 1.8, pad = size * 0.8
    const wide = key + size * 0.5 + Math.max(...names.map(n => widthOf(n, size, family).w))
    const lx = p.legend[1] === 'l' ? pad : w - pad - wide
    const ly = p.legend[0] === 't' ? pad : h - pad - row * names.length
    names.forEach((n, i) => {
      const c = curves[i], y = ly + row * (i + 0.5)
      if (c.kind === 'bars' || c.kind === 'area') out.push({ shape: 'rect', x: lx + key * 0.3, y: y - size * 0.36, w: key * 0.7, h: size * 0.72, fill: c.color, stroke: 'none', ...(c.kind === 'area' ? { opacity: 0.45 } : {}) })
      else {
        if (c.kind !== 'points') out.push({ shape: 'path', cmds: [['M', lx, y], ['L', lx + key, y]], stroke: c.color, width: line * 1.4, ...(c.dash ? { dash: 'dash' } : {}) })
        if (c.kind !== 'line') out.push(markSpec(c.mark ?? 'circle', lx + key / 2, y, size * 0.24, c.color, thinLine))
      }
      text(n, lx + key + size * 0.5 + widthOf(n, size, family).w / 2, y)
    })
  }
  return out
}
