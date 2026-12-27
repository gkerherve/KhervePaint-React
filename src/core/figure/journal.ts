// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// A figure held against what a journal asks for: the size of its letters,
// its lines, its pictures, its page. The numbers are the publishers' general
// ones for the printed size; a journal's own page has the last word.
import { contentRect, matMul, vectorItems, itemToParent, type Item, type Mat, type Scene } from '../paint/paintModel.ts'
import { itemPrims, type Prim } from '../paint/paintRender.ts'
import { isHidden } from '../paint/paintTags.ts'

export interface Journal {
  id: string, name: string
  // Points at the printed size.
  text: number, line: number
  // Pictures; pictures with letters and lines in them.
  photo: number, art: number
  widths: number[], height: number          // mm
  // Usual values, not read on the publisher's own page.
  usual?: boolean
}
export const JOURNALS: Journal[] = [
  { id: 'acs', name: 'ACS', text: 4.5, line: 0.5, photo: 300, art: 600, widths: [82.55, 177.8], height: 232 },
  { id: 'nature', name: 'Nature', text: 5, line: 0.25, photo: 300, art: 300, widths: [89, 120, 136, 183], height: 170 },
  { id: 'science', name: 'Science', text: 5, line: 0.5, photo: 300, art: 300, widths: [55, 121, 183], height: 230, usual: true },
  { id: 'cell', name: 'Cell', text: 6, line: 0.5, photo: 300, art: 500, widths: [85, 114, 174], height: 200, usual: true },
  { id: 'rsc', name: 'RSC', text: 7, line: 0.5, photo: 600, art: 600, widths: [83, 171], height: 233 },
  { id: 'els', name: 'Elsevier', text: 7, line: 0.25, photo: 300, art: 500, widths: [30, 90, 140, 190], height: 240 },
  { id: 'ieee', name: 'IEEE', text: 6, line: 0.5, photo: 300, art: 600, widths: [88.9, 181], height: 216 },
  { id: 'wiley', name: 'Wiley', text: 6, line: 0.5, photo: 300, art: 600, widths: [80, 170], height: 230, usual: true },
  { id: 'pnas', name: 'PNAS', text: 6, line: 0.5, photo: 300, art: 600, widths: [87, 114, 178], height: 225, usual: true },
]
export const journalOf = (id: string) => JOURNALS.find(j => j.id === id) ?? null
const mm = (s: Scene, px: number) => px / s.dpi * 25.4
// The journal whose column the page is as wide as.
export const fits = (s: Scene, j: Journal) => j.widths.some(w => Math.abs(w - mm(s, s.width)) < 0.15)
export const guessJournal = (s: Scene): Journal | null => JOURNALS.find(j => fits(s, j)) ?? null

export type Found = 'text' | 'line' | 'photo' | 'export' | 'width' | 'height' | 'off' | 'font'
export interface Issue { kind: Found, items: Item[], worst: number }
interface Worst { text: number, line: number, photo: number, font: boolean }

const REDRAWN = ['model', 'solid', 'reaction', 'equation', 'plot', 'scalebar', 'symbol']
const drawnBy = (it: Item) => it.type === 'group' && REDRAWN.some(k => (it as unknown as Record<string, unknown>)[k])
const size = (m: Mat) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))
const close = (v: number, least: number) => v < least - 0.04

function worst(it: Item, s: Scene): Worst {
  const w: Worst = { text: Infinity, line: Infinity, photo: Infinity, font: false }
  const pt = 72 / s.dpi
  // The outline of a filled shape in a ready-made object may be fine.
  const fine = drawnBy(it)
  const go = (p: Prim, m: Mat) => {
    if (p.k === 'g') { const n = matMul(p.m, m); p.children.forEach(c => go(c, n)) }
    else if (p.k === 'text') { if (p.text.trim()) { w.text = Math.min(w.text, p.font.px * size(m) * pt); if (!/helvetica|arial|times|courier|symbol/i.test(p.font.family)) w.font = true } }
    else if (p.k === 'path') { if (p.stroke && p.stroke.width > 0 && p.stroke.color.a16 > 0 && !(fine && p.fill)) w.line = Math.min(w.line, p.stroke.width * size(m) * pt) }
    else { const n = it.type === 'image' ? it._w ?? 0 : 0; const wide = p.w * Math.hypot(m[0], m[1]) / s.dpi; if (n && wide) w.photo = Math.min(w.photo, n / wide) }
  }
  go(itemPrims(it, s.dpi), [1, 0, 0, 1, 0, 0])
  return w
}

// `out`: the resolution a picture of the page is exported at; 0 for a PDF.
export function checkFigure(s: Scene, j: Journal, out = 0): Issue[] {
  const items = vectorItems(s).filter(it => !isHidden(s, it))
  const seen = items.map(it => ({ it, w: worst(it, s) }))
  const issues: Issue[] = []
  const add = (kind: Found, list: { it: Item, v: number }[]) => { if (list.length) issues.push({ kind, items: list.map(q => q.it), worst: Math.min(...list.map(q => q.v)) }) }
  add('text', seen.filter(q => close(q.w.text, j.text)).map(q => ({ it: q.it, v: q.w.text })))
  add('line', seen.filter(q => close(q.w.line, j.line)).map(q => ({ it: q.it, v: q.w.line })))
  add('photo', seen.filter(q => q.w.photo < j.photo - 1).map(q => ({ it: q.it, v: q.w.photo })))
  const drawn = seen.some(q => q.w.text < Infinity || q.w.line < Infinity)
  if (out && out < (drawn ? j.art : j.photo)) issues.push({ kind: 'export', items: [], worst: out })
  const [w, h] = [mm(s, s.width), mm(s, s.height)]
  if (w > Math.max(...j.widths) + 0.5) issues.push({ kind: 'width', items: [], worst: w })
  if (h > j.height + 0.5) issues.push({ kind: 'height', items: [], worst: h })
  add('off', items.filter(it => { const r = contentRect({ ...s, raster: null, items: [it] }); const t = 0.02 * s.dpi; return r.x < -t || r.y < -t || r.x + r.w > s.width + t || r.y + r.h > s.height + t }).map(it => ({ it, v: 0 })))
  add('font', seen.filter(q => q.w.font).map(q => ({ it: q.it, v: 0 })))
  return issues
}

// Small letters and thin lines brought up to what is asked. What is drawn
// from its own settings (a graph, an equation, an object's own lettering)
// is left: true when all is well afterwards.
export function repair(s: Scene, j: Journal): boolean {
  const pt = s.dpi / 72
  const go = (it: Item, m: Mat, mine: boolean) => {
    const own = matMul(itemToParent(it), m)
    const k = size(own) || 1
    if (it.type === 'group') { const g = it as unknown as Record<string, unknown>; if (!g.plot && !g.equation && !g.scalebar) it.children.forEach(c => go(c, own, mine && !drawnBy(it))); return }
    const big = Math.ceil(j.text * pt / k * 100) / 100
    if (it.type === 'text') { if (mine && it.size < big) it.size = big; return }
    if (mine && 'label' in it && it.label && (it.labelSize ?? 12) < big) it.labelSize = big
    const thick = Math.ceil(j.line * pt / k * 1000) / 1000
    if ('pen' in it && !it.pen.none && it.pen.width > 0 && it.pen.width < thick) it.pen = { ...it.pen, width: thick }
  }
  vectorItems(s).forEach(it => go(it, [1, 0, 0, 1, 0, 0], true))
  return !checkFigure(s, j).some(i => i.kind === 'text' || i.kind === 'line')
}
