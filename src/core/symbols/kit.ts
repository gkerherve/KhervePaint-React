// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// The drawing kit of the object libraries: a small pen (`Draw`) whose every
// shape ends up a Bézier path with a flat or two-stop gradient fill, so a
// placed object is ordinary, editable vector art. Its materials give the
// family one look: glass you can see through, liquids with a surface, metal
// lit from the left. `lathe` turns a half-profile into a vessel or a turned
// part and `stack` piles up cylinders, both seen slightly from above.
import { mapCmd } from '../paint/paintModel.ts'
import { type Cmd, type Mat, matMul } from '../paint/paintGeom.ts'
import { pathFromD } from '../paint/paintSvg.ts'

export type Spec = Record<string, unknown>
export type Fill = string | null | { kind: string, c1: string, c2: string, angle?: number }
export interface Style { s?: string | null, w?: number, op?: number, dash?: 'dash' | 'dot' | 'dashdot' }

export const INK = '#2b3440'
export const lin = (c1: string, c2: string, angle = 0): Fill => ({ kind: 'linear', c1, c2, angle })
export const rad = (c1: string, c2: string): Fill => ({ kind: 'radial', c1, c2 })
// A ball lit from the top left: rim colour, light colour.
export const ball = (rim: string, light: string): Fill => ({ kind: 'sun', c1: rim, c2: light })

const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
export function mix(a: string, b: string, t: number): string {
  const x = hex(a), y = hex(b)
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
export const light = (c: string, t = 0.5) => mix(c, '#ffffff', t)
export const dark = (c: string, t = 0.35) => mix(c, '#10161e', t)
// #aarrggbb from #rrggbb and an opacity.
export const alpha = (c: string, a: number) => '#' + Math.round(a * 255).toString(16).padStart(2, '0') + c.slice(1)

export const STEEL = '#aab4c0', DARKSTEEL = '#6f7b89', BLACK = '#39424e', WHITE = '#eef1f5', BLUE = '#4a86cf',
  RED = '#d2504a', GREEN = '#4fa66a', ORANGE = '#e8963a', YELLOW = '#f0c648', COPPER = '#c98453', BRASS = '#d2ae55',
  WATER = '#6db7e8', GLASS = '#cfe4f0', RUBBER = '#4a4f58', WOOD = '#c79a66', PURPLE = '#8d6bc4', PINK = '#e58fa0'

export type Profile = [number, number][]
// A quarter-ish arc of a profile: points (r, y) round a centre.
export function turn(cr: number, cy: number, rr: number, ry: number, a0: number, a1: number, n = 14): Profile {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180
    return [Math.max(0, cr + rr * Math.cos(a)), cy + ry * Math.sin(a)]
  })
}

const f = (v: number) => +v.toFixed(2)

export class Draw {
  specs: Spec[] = []
  private m: Mat = [1, 0, 0, 1, 0, 0]
  private rot = 0

  // Draw `body` moved to (x, y), turned by `deg` and scaled.
  at(x: number, y: number, deg: number, body: () => void, k = 1): this {
    const [m0, r0] = [this.m, this.rot]
    const a = deg * Math.PI / 180
    this.m = matMul([k * Math.cos(a), k * Math.sin(a), -k * Math.sin(a), k * Math.cos(a), x, y], m0)
    this.rot += deg
    body()
    this.m = m0; this.rot = r0
    return this
  }

  cmds(c: Cmd[], fill: Fill, st: Style = {}): this {
    const grad = fill && typeof fill === 'object' && fill.kind === 'linear' ? { ...fill, angle: (fill.angle ?? 0) + this.rot } : fill
    const spec: Spec = {
      shape: 'path', cmds: c.map(x => mapCmd(x, this.m)).map(x => x.map(v => (typeof v === 'number' ? f(v) : v))),
      fill: grad ?? 'none', stroke: st.s === null ? 'none' : st.s ?? INK, width: st.w ?? 1.6,
    }
    if (st.op !== undefined) spec.opacity = st.op
    if (st.dash) spec.dash = st.dash
    this.specs.push(spec)
    return this
  }
  path(d: string, fill: Fill = null, st: Style = {}) { return this.cmds(pathFromD(d), fill, st) }
  poly(p: number[][], fill: Fill = null, st: Style = {}) { return this.path('M' + p.map(q => q.join(' ')).join('L') + 'Z', fill, st) }
  line(x1: number, y1: number, x2: number, y2: number, st: Style = {}) { return this.path(`M${x1} ${y1}L${x2} ${y2}`, null, st) }
  lines(p: number[][], st: Style = {}) { return this.path('M' + p.map(q => q.join(' ')).join('L'), null, st) }
  rect(x: number, y: number, w: number, h: number, fill: Fill = null, st: Style = {}, r = 0) {
    r = Math.min(r, w / 2, h / 2)
    return this.path(r ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
      : `M${x} ${y}H${x + w}V${y + h}H${x}Z`, fill, st)
  }
  ell(cx: number, cy: number, rx: number, ry: number, fill: Fill = null, st: Style = {}) {
    return this.path(`M${cx - rx} ${cy}A${rx} ${ry} 0 0 1 ${cx + rx} ${cy}A${rx} ${ry} 0 0 1 ${cx - rx} ${cy}Z`, fill, st)
  }
  circ(cx: number, cy: number, r: number, fill: Fill = null, st: Style = {}) { return this.ell(cx, cy, r, r, fill, st) }
  text(x: number, y: number, s: string, size = 14, color = INK, o: Spec = {}) {
    const m = this.m
    this.specs.push({ shape: 'text', text: s, x: f(m[0] * x + m[2] * y + m[4]), y: f(m[1] * x + m[3] * y + m[5]), size: size * Math.hypot(m[0], m[1]), color, anchor: 'center', ...o })
    return this
  }
  arrow(x1: number, y1: number, x2: number, y2: number, color = INK, w = 2.4, head = 11) {
    const a = Math.atan2(y2 - y1, x2 - x1), c = Math.cos(a), s = Math.sin(a)
    this.line(x1, y1, x2 - c * head * 0.8, y2 - s * head * 0.8, { s: color, w })
    return this.poly([[x2, y2], [x2 - c * head - s * head * 0.42, y2 - s * head + c * head * 0.42], [x2 - c * head * 0.75, y2 - s * head * 0.75],
      [x2 - c * head + s * head * 0.42, y2 - s * head - c * head * 0.42]], color, { s: null })
  }

  // An upright cylinder seen a little from above: x is its left side, y the
  // middle of its top ellipse, h its straight height.
  cyl(x: number, y: number, w: number, h: number, c = STEEL, o: { e?: number, top?: string, shine?: boolean } = {}) {
    const rx = w / 2, ry = o.e ?? Math.min(w * 0.13, 14)
    this.path(`M${x} ${y}V${y + h}A${rx} ${ry} 0 0 0 ${x + w} ${y + h}V${y}Z`, lin(light(c, 0.3), dark(c, 0.3)))
    if (o.shine !== false && w > 9) {
      const a = x + w * 0.16, b = w * 0.13
      const dy = (t: number) => ry * Math.sqrt(1 - ((t - x - rx) / rx) ** 2)
      this.path(`M${a} ${y + dy(a)}V${y + h + dy(a)}L${a + b} ${y + h + dy(a + b)}V${y + dy(a + b)}Z`, '#ffffff', { s: null, op: 0.45 })
    }
    return this.ell(x + rx, y, rx, ry, lin(o.top ?? light(c, 0.62), o.top ? light(o.top, 0.3) : light(c, 0.2)))
  }

  // Cylinders on a common axis, from the bottom up: [width, height, colour].
  stack(cx: number, bottom: number, parts: [number, number, string?][], tilt = 0.13): number {
    let y = bottom
    for (const [w, h, c] of parts) { y -= h; this.cyl(cx - w / 2, y, w, h, c ?? STEEL, { e: Math.max(1.5, w * tilt) }) }
    return y
  }

  // A glass vessel turned from the half-profile (r, y), top to bottom, with
  // liquid up to `level` (a y); closed at the foot if its last r is not 0.
  lathe(cx: number, prof: Profile, o: { level?: number, liquid?: string, rim?: boolean, tilt?: number, glass?: string, wall?: number } = {}) {
    const tilt = o.tilt ?? 0.14, g = o.glass ?? GLASS
    const side = (p: Profile, sgn: number) => p.map(([r, y]) => `${f(cx + sgn * r)} ${f(y)}`)
    const last = prof[prof.length - 1], first = prof[0]
    const outline = (p: Profile) => {
      const [rl, yl] = p[p.length - 1], [r0] = p[0]
      const foot = rl > 1 ? `A${rl} ${f(rl * tilt)} 0 0 1 ${f(cx - rl)} ${yl}` : ''
      return `M${side(p, 1).join('L')}${foot}L${side([...p].reverse(), -1).join('L')}`
        + (r0 > 1 ? `A${r0} ${f(r0 * tilt)} 0 0 0 ${f(cx + r0)} ${p[0][1]}Z` : 'Z')
    }
    // the back of the rim, then the glass
    if (o.rim !== false) this.ell(cx, first[1], first[0], first[0] * tilt, alpha(g, 0.35), { w: 1.3 })
    this.path(outline(prof), lin(alpha(light(g, 0.55), 0.6), alpha(dark(g, 0.12), 0.7)), { s: null })
    if (o.level !== undefined) {
      const wall = o.wall ?? 2, L = o.level
      const below: Profile = []
      prof.forEach(([r, y], i) => {
        const prev = prof[i - 1]
        if (y >= L && prev && prev[1] < L) below.push([Math.max(0.5, prev[0] + (r - prev[0]) * (L - prev[1]) / (y - prev[1]) - wall), L])
        if (y >= L) below.push([Math.max(0, r - wall), Math.min(y, last[1] - wall * 0.7)])
      })
      const c = o.liquid ?? WATER
      if (below.length > 1) {
        this.path(outline(below), lin(alpha(light(c, 0.25), 0.88), alpha(dark(c, 0.14), 0.92)), { s: null })
        this.ell(cx, L, below[0][0], below[0][0] * tilt, alpha(light(c, 0.5), 0.95), { s: dark(c, 0.2), w: 0.9 })
      }
    }
    // a long highlight down the left, a short one at the right
    const hl = prof.filter(([r], i) => r > 3 && i > 0 && i < prof.length)
    if (hl.length > 1) {
      const band = (a: number, b: number, op: number) => this.path('M' + hl.map(([r, y]) => `${f(cx - r * a)} ${f(y)}`).join('L')
        + 'L' + [...hl].reverse().map(([r, y]) => `${f(cx - r * b)} ${f(y)}`).join('L') + 'Z', '#ffffff', { s: null, op })
      band(0.8, 0.62, 0.55); band(-0.86, -0.78, 0.35)
    }
    this.path(outline(prof), null, { w: 1.6 })
    return this
  }

  // Graduations: short marks inwards from the right of a vessel.
  marks(x: number, y0: number, y1: number, n: number, len = 14, major = 5) {
    for (let i = 0; i <= n; i++) {
      const y = y0 + (y1 - y0) * i / n
      this.line(x, y, x - (i % major === 0 ? len : len * 0.55), y, { w: 1, s: '#4b5a69' })
    }
    return this
  }

  // An instrument box: soft front, a highlight along the top.
  box(x: number, y: number, w: number, h: number, c = WHITE, r = 7) {
    this.rect(x, y, w, h, lin(light(c, 0.45), dark(c, 0.14), 90), {}, r)
    return this.rect(x + 3, y + 3, w - 6, Math.min(5, h * 0.12), '#ffffff', { s: null, op: 0.6 }, 2.5)
  }
  // A block with depth: front, top and right faces.
  block(x: number, y: number, w: number, h: number, d: number, c = STEEL) {
    this.poly([[x, y], [x + d, y - d * 0.6], [x + w + d, y - d * 0.6], [x + w, y]], light(c, 0.55))
    this.poly([[x + w, y], [x + w + d, y - d * 0.6], [x + w + d, y + h - d * 0.6], [x + w, y + h]], dark(c, 0.25))
    return this.rect(x, y, w, h, lin(light(c, 0.25), c, 90))
  }
  screen(x: number, y: number, w: number, h: number, text = '', color = '#7df0c0') {
    this.rect(x, y, w, h, lin('#22303c', '#0f1821', 90), { w: 1.2 }, 3)
    return text ? this.text(x + w / 2, y + h / 2, text, h * 0.62, color, { family: 'Menlo' }) : this
  }
  knob(x: number, y: number, r: number, c = BLACK, a = -50) {
    this.circ(x, y, r, ball(dark(c, 0.3), light(c, 0.4)), { w: 1.2 })
    const t = a * Math.PI / 180
    return this.line(x + r * 0.3 * Math.cos(t), y + r * 0.3 * Math.sin(t), x + r * 0.85 * Math.cos(t), y + r * 0.85 * Math.sin(t), { s: '#ffffff', w: 1.6 })
  }
}

export interface Entry { label: string, w: number, h: number, draw: (d: Draw) => void, tags?: string }
export type Table = Record<string, Entry>
export const sym = (label: string, w: number, h: number, draw: (d: Draw) => void, tags = ''): Entry => ({ label, w, h, draw, tags })
