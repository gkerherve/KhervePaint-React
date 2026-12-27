// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Real sizes on pictures. A picture's `calib` says how much one of its
// pixels is; what is measured over it carries the scale it was measured at.
import {
  centerOrigin, flatten, itemToParent, mapPt, matInvert, matMul, outlinePath, rectContains, boundingRect, IDENTITY, vectorItems,
  type BoxItem, type ImageItem, type Item, type LineItem, type Mat, type PolygonItem, type Pt, type Scene,
} from '../paint/paintModel.ts'
import { isHidden, newId, type Calib } from '../paint/paintTags.ts'

// Lengths in metres.
export const UNITS: Record<string, number> = { pm: 1e-12, 'Å': 1e-10, nm: 1e-9, 'µm': 1e-6, mm: 1e-3, cm: 1e-2, m: 1, km: 1e3, in: 0.0254 }
export const convert = (v: number, from: string, to: string): number => (from === to || !(from in UNITS) || !(to in UNITS) ? v : v * UNITS[from] / UNITS[to])
// "um", "micron", "Angstrom"… as people write them.
export function unitOf(s: string): string | null {
  const t = s.trim().replace('μ', 'µ')
  if (t in UNITS) return t
  return ({ um: 'µm', micron: 'µm', microns: 'µm', 'micrometer': 'µm', a: 'Å', angstrom: 'Å', ang: 'Å', inch: 'in', nanometer: 'nm', millimeter: 'mm' } as Record<string, string>)[t.toLowerCase()] ?? null
}
// 1, 2 or 5 times a power of ten, at most v.
export function niceLength(v: number): number {
  if (!(v > 0)) return 1
  const p = 10 ** Math.floor(Math.log10(v) + 1e-9)
  const k = v / p
  return +((k >= 5 ? 5 : k >= 2 ? 2 : 1) * p).toPrecision(12)
}
// The unit that keeps a length between 1 and 1000: 0.5 µm is 500 nm.
export function tidy(v: number, unit: string): { v: number; unit: string } {
  if (!(unit in UNITS) || unit === 'in' || unit === 'Å' || (v >= 1 && v < 1000)) return { v, unit }
  for (const u of ['km', 'm', 'mm', 'µm', 'nm', 'pm']) { const n = convert(v, unit, u); if (n >= 1 - 1e-9) return { v: +n.toPrecision(12), unit: u } }
  return { v, unit }
}
export const fmt = (v: number): string => String(+v.toPrecision(6))

// The pictures with where each stands, topmost first, groups looked into.
export function pictures(s: Scene): { it: ImageItem; m: Mat }[] {
  const out: { it: ImageItem; m: Mat }[] = []
  const walk = (items: Item[], m: Mat) => { for (const it of items) { const own = matMul(itemToParent(it), m); if (it.type === 'image') out.push({ it, m: own }); else if (it.type === 'group') walk(it.children, own) } }
  walk(vectorItems(s).filter(it => !isHidden(s, it)), IDENTITY)
  return out.reverse()
}
export const pictureAt = (s: Scene, p: Pt): { it: ImageItem; m: Mat } | null =>
  pictures(s).find(({ it, m }) => rectContains(boundingRect(it), mapPt(matInvert(m), p))) ?? null
const across = (m: Mat): number => Math.hypot(m[0], m[1])
// Real length of one page pixel over the picture at p.
export function calibAt(s: Scene, p: Pt): Calib | null {
  const hit = pictures(s).find(({ it, m }) => it.calib && rectContains(boundingRect(it), mapPt(matInvert(m), p)))
  return hit ? { per: hit.it.calib!.per / across(hit.m), unit: hit.it.calib!.unit } : null
}

export type Measured = LineItem | BoxItem | PolygonItem
export const canMeasure = (it: Item): it is BoxItem | PolygonItem => it.type === 'rect' || it.type === 'ellipse' || it.type === 'roundrect' || it.type === 'polygon' || it.type === 'arc'
// Give a measurement the scale of the picture it lies on.
export function stamp(s: Scene, it: Item, at?: Pt): void {
  const m = itemToParent(it)
  const r = boundingRect(it)
  const c = calibAt(s, at ?? mapPt(m, { x: r.x + r.w / 2, y: r.y + r.h / 2 }))
  if (!c) { delete it.calib; return }
  it.calib = c
  if (it.type === 'dimension') it.unit = c.unit
}
// Everything measured over a picture takes its new scale.
export function restamp(s: Scene, pic: ImageItem): Item[] {
  const where = pictures(s).find(x => x.it === pic)
  if (!where) return []
  const out: Item[] = []
  for (const it of s.items) {
    if (it.type !== 'dimension' && !it.measure) continue
    const m = itemToParent(it)
    const r = boundingRect(it)
    const mid = mapPt(m, { x: r.x + r.w / 2, y: r.y + r.h / 2 })
    if (pictureAt(s, mid)?.it !== pic) continue
    stamp(s, it, mid)
    out.push(it)
  }
  return out
}

export function areaOf(it: Item): number {
  const path = outlinePath(it)
  if (!path) return 0
  const m = itemToParent(it)
  let a = 0
  for (const l of flatten(path, 48)) for (let i = 0; i < l.length; i++) { const [p, q] = [l[i], l[(i + 1) % l.length]]; a += p.x * q.y - q.x * p.y }
  return Math.abs(a / 2 * (m[0] * m[3] - m[1] * m[2]))
}
export function areaLabel(it: Item, dpi: number): string {
  const c = it.calib ?? { per: 25.4 / dpi, unit: 'mm' }
  const v = areaOf(it) * c.per * c.per
  return `${v.toFixed(v >= 1000 ? 0 : it.measure?.decimals ?? (v < 1 ? 3 : 1))} ${c.unit}²`
}

// ── scale bars ──
// `image`: the picture it belongs to (its id), `m` where that was last;
// `per`: real length of one page pixel.
export interface ScaleBar { length: number; unit: string; color: string; size: number; thick: number; box: boolean; per: number; perUnit: string; image?: string; m?: number[] }
export const barWidth = (b: ScaleBar): number => convert(b.length, b.unit, b.perUnit) / b.per
export function barLength(px: number, b: { per: number; perUnit: string }): { length: number; unit: string } {
  const n = tidy(niceLength(px * b.per), b.perUnit)
  return { length: n.v, unit: n.unit }
}
export function barSpecs(b: ScaleBar): Record<string, unknown>[] {
  const w = barWidth(b)
  const text = `${fmt(b.length)} ${b.unit}`
  const pad = b.size * 0.5
  const wide = Math.max(w, text.length * b.size * 0.62)
  const out: Record<string, unknown>[] = []
  const back = b.color.toLowerCase() === '#ffffff' ? '#000000' : '#ffffff'
  if (b.box) out.push({ shape: 'rect', x: -wide / 2 - pad, y: -b.size * 1.35 - pad * 0.6, w: wide + 2 * pad, h: b.size * 1.35 + b.thick + pad * 1.6, stroke: 'none', fill: back })
  out.push({ shape: 'rect', x: -w / 2, y: 0, w, h: b.thick, stroke: 'none', fill: b.color })
  out.push({ shape: 'text', x: 0, y: -b.size * 0.72, text, size: b.size, stroke: b.color, anchor: 'center' })
  return out
}
export function imageId(it: Item): string { return (it.id ??= newId()) }

// ── panel letters ──
export const PANEL_STYLES: [string, string][] = [['a', 'a, b, c'], ['A', 'A, B, C'], ['(a)', '(a), (b), (c)'], ['a)', 'a), b), c)'], ['(A)', '(A), (B), (C)'], ['i', 'i, ii, iii']]
export function panelText(i: number, style: string): string {
  if (style === 'i') return ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'][i] ?? String(i + 1)
  let s = ''
  for (let n = i; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(97 + n % 26) + s
  return style.replace(/a/i, c => (c === 'A' ? s.toUpperCase() : s))
}
// As a page is read: row after row, left to right. Boxes that share most of
// their height are one row.
export function readingOrder<T>(list: { it: T; r: { x: number; y: number; w: number; h: number } }[]): T[] {
  const rest = [...list].sort((a, b) => a.r.y - b.r.y)
  const out: T[] = []
  while (rest.length) {
    const f = rest[0].r
    const row = rest.filter(x => x.r.y < f.y + f.h * 0.5)
    for (const x of row) rest.splice(rest.indexOf(x), 1)
    out.push(...row.sort((a, b) => a.r.x - b.r.x).map(x => x.it))
  }
  return out
}
export { centerOrigin }
