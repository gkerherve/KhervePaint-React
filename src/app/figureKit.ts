// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// What the example figures are drawn with, in mm and pt: objects from the
// libraries, labels with leader lines, beams, own drawings with the
// libraries' pen, graphs that stay graphs, and curves with real line shapes.
import { centerOrigin, makeBox, makeLine, makeText, newScene, type Item, type PathItem, type Rect, type Scene } from '../core/paint/paintModel.ts'
import type { SymbolSpec } from '../core/paint/paintSymbols.ts'
import { reactionSpecs, parseEquation, type Reaction } from '../core/mol/reaction.ts'
import { groupFrom, placeSolid } from '../core/three/solids.ts'
import { alpha, dark, Draw, light, lin, RED } from '../core/symbols/kit.ts'
import { COLORS, plotSpecs, rangeOf, type Column, type Curve, type Plot } from '../core/figure/plot.ts'
import { inkRect } from './doc.ts'
import { build as buildItem, centre, fromKey } from './insert.ts'

export interface TextStyle { size?: number, bold?: boolean, italic?: boolean, color?: string, left?: boolean }
export interface Graph {
  x: number, y: number, w: number, h: number
  // The curves over the shared numbers across.
  xs: number[]
  curves: (Partial<Curve> & { name?: string, v: (number | null)[] })[]
  xl: string, yl: string
  xr?: [number, number], yr?: [number, number]
  flip?: boolean, log?: boolean, bare?: boolean, legend?: Plot['legend']
  // Names over the curve: at x, a little above y.
  marks?: [number, number, string, TextStyle?][]
}

const DPI = 300
export const mm = (v: number) => v / 25.4 * DPI
export const pt = (v: number) => v / 72 * DPI

export class Fig {
  s: Scene
  n = 0
  constructor(w: number, h: number) { this.s = Object.assign(newScene(Math.round(mm(w)), Math.round(mm(h))), { dpi: DPI, gridMm: 5, showGrid: false, snap: false, infinite: false }) }
  add<T extends Item>(it: T): T { it.z = this.n++ * 1e-3; this.s.items.push(it); return it }
  // An object, its longer side `size` mm, in the middle of (x, y).
  put(key: string, x: number, y: number, size: number, repr?: string): Item | null {
    const p = fromKey(key)
    const it = p && buildItem(p.kind === 'molecule' ? { ...p, repr: repr ?? '3d' } : p, this.s, { x: mm(x), y: mm(y) }, mm(size))
    return it && this.add(it)
  }
  text(t: string, x: number, y: number, o: TextStyle = {}): void {
    // Lines under each other are centred one by one.
    const lines = t.split('\n'), step = (o.size ?? 8) * 0.42
    if (lines.length > 1) { lines.forEach((l, i) => this.text(l, x, y + (i - (lines.length - 1) / 2) * step, o)); return }
    const it = makeText(t, { family: 'Helvetica', size: pt(o.size ?? 8), bold: !!o.bold, italic: !!o.italic, color: o.color ?? '#ff1a1a1a' })
    centerOrigin(it)
    centre(it, { x: mm(x), y: mm(y) })
    if (o.left) it.pos.x += mm(x) - inkRect(it).x
    this.add(it)
  }
  arrow(x1: number, y1: number, x2: number, y2: number, o: { color?: string, w?: number, bend?: [number, number], dash?: 'dash' } = {}): void {
    const it = makeLine('arrow', mm(x1), mm(y1), mm(x2), mm(y2), { color: o.color ?? '#ff404040', width: pt(o.w ?? 1.25), ...(o.dash ? { dash: o.dash } : {}) })
    if (o.bend) it.bend = [mm(o.bend[0]), mm(o.bend[1])]
    centerOrigin(it)
    this.add(it)
  }
  line(x1: number, y1: number, x2: number, y2: number, color = '#ff404040', w = 0.75): void { const it = makeLine('line', mm(x1), mm(y1), mm(x2), mm(y2), { color, width: pt(w) }); centerOrigin(it); this.add(it) }
  panel(x: number, y: number, w: number, h: number, fill: string, r = 3): void {
    const it = makeBox('roundrect', { x: mm(x), y: mm(y), w: mm(w), h: mm(h) }, { color: '#ff000000', width: 1, none: true }, { color: fill })
    it.radius = mm(r)
    centerOrigin(it)
    this.add(it)
  }
  solid(name: string, x: number, y: number, box: number, color: string, material = 'plastic'): void {
    const g = placeSolid(this.s, { name, color, material, shadow: false, box: mm(box) }, { x: mm(x), y: mm(y) })
    if (g) { g.z = this.n++ * 1e-3; centre(g, { x: mm(x), y: mm(y) }) }
  }
  scheme(eq: string, x: number, y: number, unit: number, o: Partial<Reaction> = {}): void {
    const r = { ...parseEquation(eq), style: 'skeletal', states: true, labels: false, unit: mm(unit), ...o }
    const g = groupFrom(reactionSpecs(r, r.unit).specs, 0, { x: 0, y: 0 })
    g.reaction = r
    centre(g, { x: mm(x), y: mm(y) })
    this.add(g)
  }
  // Its place on the page, in mm.
  rect(it: Item | null): Rect { const r = inkRect(it!), k = 25.4 / DPI; return { x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k } }
  // An object turned by `deg`.
  turned(key: string, x: number, y: number, size: number, deg: number): Item | null {
    const it = this.put(key, x, y, size)
    if (it) {
      it.rotation = deg; centre(it, { x: mm(x), y: mm(y) })
      // Its name stays the right way up.
      if (Math.abs(deg) > 90 && it.type === 'group') for (const c of it.children) if (c.type === 'text') c.rotation += 180
    }
    return it
  }
  // Another name on an object that carries one.
  rename(it: Item | null, name: string, ...was: string[]): void {
    const t = it?.type === 'group' && name && it.children.find(c => c.type === 'text' && (!was.length || was.includes(c.text)))
    if (t && t.type === 'text') { const c = centreOf(t); t.text = name; centerOrigin(t); centre(t, c) }
  }
  // The laser with a beam of this colour instead of its red one.
  laser(x: number, y: number, size: number, color: string): Item | null {
    const it = this.put('optics:laser', x, y, size)
    if (it?.type === 'group') for (const c of it.children) if (isBeam(c)) c.pen = { ...c.pen, color: c.pen.color.slice(0, 3) + color.slice(1) }
    return it
  }
  // An object without the red beam its library picture shows.
  bare(key: string, x: number, y: number, size: number): Item | null {
    const it = this.put(key, x, y, size)
    if (it?.type === 'group') it.children = it.children.filter(c => !isBeam(c))
    return it
  }
  // A thin optic seen on its edge: a mirror, a dichroic plate.
  plate(x: number, y: number, deg: number, color: string): void { this.draw(d => { d.at(x, y, deg, () => d.rect(-7, -0.8, 14, 1.6, lin(alpha('#ffffff', 0.95), alpha(color, 0.95), 90))) }) }
  // The heading of a technique, and the pale ground its apparatus stands on.
  head(title: string, sub: string, w = 102): void {
    this.text(title, 5, 6.5, { size: 12, bold: true, left: true })
    this.text(sub, 5, 12.3, { size: 8, color: '#ff5a6675', left: true })
    this.panel(5, 17, w, this.s.height / mm(1) - 22, '#fff4f6f9', 2.5)
  }
  letters(...at: [string, number, number][]): void { for (const [t, x, y] of at) this.text(t, x, y, { size: 10, bold: true, left: true }) }
  // A label, with a thin line to what it names.
  label(t: string, x: number, y: number, to?: [number, number], o: TextStyle = {}): void {
    const n = this.s.items.length
    this.text(t, x, y, { size: 7, ...o })
    if (!to) return
    let [l, r, a, b] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const it of this.s.items.slice(n)) { const q = this.rect(it); l = Math.min(l, q.x); r = Math.max(r, q.x + q.w); a = Math.min(a, q.y); b = Math.max(b, q.y + q.h) }
    const from: [number, number] = to[0] < l - 0.5 ? [l - 0.6, y] : to[0] > r + 0.5 ? [r + 0.6, y] : [to[0], to[1] < y ? a + 0.2 : b - 0.2]
    this.line(from[0], from[1], to[0], to[1], '#ff8a94a1', 0.5)
  }
  // The libraries' pen, in mm: one object on the page.
  draw(body: (d: Draw) => void): Item {
    const d = new Draw()
    d.at(0, 0, 0, () => body(d), mm(1))
    // Pen widths are the libraries': 1.6 is 0.75 pt.
    for (const s of d.specs) if (typeof s.width === 'number') s.width *= pt(0.47)
    return this.add(groupFrom(d.specs as unknown as SymbolSpec[], 0, { x: 0, y: 0 }))
  }
  // A beam through points: a soft glow and a bright core.
  beam(p: number[][], color: string, w = 1): void {
    this.draw(d => { d.lines(p, { s: alpha(color, 0.25), w: w * 7 }); d.lines(p, { s: color, w: w * 2.4 }) })
  }
  // An instrument's box with its name.
  unit(t: string, x: number, y: number, w: number, h: number, c = '#e8ecf1'): void {
    this.draw(d => { d.rect(x - w / 2, y - h / 2, w, h, lin(light(c, 0.5), dark(c, 0.1), 90), {}, 1.4); d.rect(x - w / 2 + 0.7, y - h / 2 + 0.6, w - 1.4, 0.7, '#ffffff', { s: null, op: 0.7 }, 0.35) })
    this.text(t, x, y, { size: 7, color: parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5, 7), 16) < 420 ? '#ffffffff' : '#ff1a1a1a' })
  }
  graph(g: Graph): void {
    const cols: Column[] = [{ name: g.xl, v: g.xs.map(tidy) }, ...g.curves.map((c, i) => ({ name: c.name ?? `Curve ${i + 1}`, v: c.v.map(v => (v === null ? null : tidy(v))) }))]
    const p: Plot = {
      cols, xCol: 0, title: '', family: 'Helvetica', frame: 'box', grid: false, ticksIn: true, legend: g.legend ?? 'none', w: mm(g.w), h: mm(g.h), size: pt(7), line: pt(0.75),
      curves: g.curves.map(({ name: _n, v: _v, ...c }, i) => ({ kind: 'line', color: COLORS[i % COLORS.length], ...c, col: i + 1 })),
      x: { label: g.xl, ...(g.xr ? { min: g.xr[0], max: g.xr[1] } : {}), ...(g.flip ? { flip: true } : {}) },
      y: { label: g.yl, ...(g.yr ? { min: g.yr[0], max: g.yr[1] } : {}), ...(g.log ? { log: true } : {}), ...(g.bare ? { bare: true } : {}) },
    }
    const it = groupFrom(plotSpecs(p) as unknown as SymbolSpec[], 0, { x: mm(g.x), y: mm(g.y) })
    it.plot = p
    this.add(it)
    const [x0, x1] = rangeOf(p, 'x'), [y0, y1] = rangeOf(p, 'y'), f = g.log ? Math.log10 : (v: number) => v
    for (const [vx, vy, t, o] of g.marks ?? []) {
      const u = (vx - x0) / (x1 - x0), v = (f(vy) - f(y0)) / (f(y1) - f(y0))
      this.text(t, g.x + (g.flip ? 1 - u : u) * g.w, g.y + (1 - v) * g.h - 1.9, { size: 6.5, ...o })
    }
  }
}

const isBeam = (c: Item): c is PathItem => c.type === 'path' && c.brush === null && !c.pen.none && c.pen.color.slice(3).toLowerCase() === RED.slice(1)
const centreOf = (it: Item) => { const r = inkRect(it); return { x: r.x + r.w / 2, y: r.y + r.h / 2 } }

// ── curves ──
const tidy = (v: number) => +v.toPrecision(5)
export const span = (a: number, b: number, n = 300) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n)
export const gauss = (x: number, c: number, w: number) => Math.exp(-4 * Math.LN2 * ((x - c) / w) ** 2)
export const lorentz = (x: number, c: number, w: number) => 1 / (1 + 4 * ((x - c) / w) ** 2)
// Centre, height, full width; `mixing` is the Lorentzian part.
export type Peak = [number, number, number]
export const peaks = (x: number, list: Peak[], mixing = 0.3) => list.reduce((s, [c, h, w]) => s + h * (mixing * lorentz(x, c, w) + (1 - mixing) * gauss(x, c, w)), 0)
export const step = (x: number, c: number, w: number) => 1 / (1 + Math.exp(-(x - c) / w))
// The same scatter each time, so a figure is always the same figure.
export function noise(seed = 7): () => number {
  let a = seed
  const next = () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296 }
  return () => (next() + next() + next() + next() - 2) * 0.9
}
