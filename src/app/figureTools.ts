// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Putting a figure together: the scale of a picture, scale bars, measured
// areas, panel letters.
import { barLength, barSpecs, canMeasure, imageId, panelText, pictures, readingOrder, restamp, stamp, unitOf, type ScaleBar } from '../core/figure/measure.ts'
import { refill } from '../core/figure/sync.ts'
import { boundingRect, centerOrigin, makeText, sceneBoundingRect, textBounds, vectorItems, type GroupItem, type ImageItem, type Item, type Pt, type TextItem } from '../core/paint/paintModel.ts'
import { removeItems } from '../core/paint/paintOps.ts'
import { groupFrom } from '../core/three/solids.ts'
import type { SymbolSpec } from '../core/paint/paintSymbols.ts'
import { capture, scene, selection, selectNew, touch } from './doc.ts'
import { centre } from './insert.ts'
import { getState, setState, toast } from './store.ts'

const pt = (n: number) => n * scene().dpi / 72

// ── the scale of a picture ──
export const pickedPicture = (): ImageItem | null => {
  const { sel } = getState()
  const pics = pictures(scene())
  if (sel.length === 1) { const p = pics.find(x => x.it === sel[0] || (sel[0].type === 'group' && sel[0].children.includes(x.it))); if (p) return p.it }
  return pics.length === 1 ? pics[0].it : null
}
export function setScale(pic: ImageItem, per: number, unit: string): void {
  pic.calib = { per, unit: unitOf(unit) ?? unit }
  for (const it of restamp(scene(), pic)) touch(it)
  capture()
}
export function startScale(): void {
  const pic = pickedPicture()
  if (pic) setState({ dialog: { kind: 'scale', data: { pic } } })
  else if (pictures(scene()).length) toast('Pick the picture to set the scale of.')
  else toast('Put a picture on the page first.')
}

// ── scale bars ──
export function newBar(pic: ImageItem | null): ScaleBar {
  const s = scene()
  const where = pic && pictures(s).find(p => p.it === pic)
  const per = where && pic.calib ? pic.calib.per / Math.hypot(where.m[0], where.m[1]) : 25.4 / s.dpi
  const perUnit = (where && pic.calib?.unit) || 'mm'
  const width = where ? pic._w! * Math.hypot(where.m[0], where.m[1]) : s.width
  return { ...barLength(width * 0.28, { per, perUnit }), per, perUnit, color: '#ffffff', size: pt(8), thick: Math.max(pt(1.8), width * 0.008), box: false, ...(where && pic.calib ? { image: imageId(pic), m: [...where.m] } : {}) }
}
export function placeBar(b: ScaleBar, replace: GroupItem | null, pic: ImageItem | null): GroupItem {
  if (replace) { replace.scalebar = b; refill(replace, barSpecs(b)); touch(replace); selectNew([replace]); capture(); return replace }
  const s = scene()
  const g = groupFrom(barSpecs(b) as unknown as SymbolSpec[], 0, { x: 0, y: 0 })
  g.scalebar = b
  const where = pic && pictures(s).find(p => p.it === pic)
  const r = where ? sceneBoundingRect(topOf(pic!)) : { x: 0, y: 0, w: s.width, h: s.height }
  const q = boundingRect(g)
  const gap = Math.min(r.w, r.h) * 0.05
  // At the bottom right, as microscopes put it.
  centre(g, { x: r.x + r.w - gap - q.w / 2, y: r.y + r.h - gap - q.h / 2 })
  s.items.push(g)
  selectNew([g])
  capture()
  return g
}
const topOf = (it: Item): Item => scene().items.find(x => x === it || (x.type === 'group' && has(x, it))) ?? it
const has = (g: GroupItem, it: Item): boolean => g.children.some(c => c === it || (c.type === 'group' && has(c, it)))

// ── areas ──
export function measureArea(items = selection()): void {
  const shapes = items.filter(canMeasure)
  if (!shapes.length) { toast('Pick a closed shape first, or draw one with the Area tool.'); return }
  // Again: it is a plain shape once more.
  const off = shapes.every(it => it.measure)
  for (const it of shapes) {
    if (off) { delete it.measure; delete it.calib; it.label = '' }
    else { it.measure = { kind: 'area' }; stamp(scene(), it); areaStyle(it) }
    touch(it)
  }
  capture()
}
export function areaStyle(it: Item): void {
  if (!canMeasure(it) || it.label) return
  Object.assign(it, { labelSize: pt(8), labelFamily: getState().style.family, labelColor: it.pen.none ? '#ff1a1a1a' : it.pen.color })
}

// ── panel letters ──
export interface PanelStyle { style: string; size: number; bold: boolean; inside: boolean; color: string }
export const panelTargets = (): Item[] => {
  const s = scene()
  const own = (it: Item) => !it.panel && !(it.type === 'group' && it.scalebar)
  const picked = selection().filter(own)
  if (picked.length > 1) return picked
  // Nothing picked: the pictures, graphs and groups that make the figure.
  const page = s.width * s.height
  return vectorItems(s).filter(it => own(it) && (it.type === 'image' || it.type === 'group') && (() => { const r = sceneBoundingRect(it); return r.w * r.h > page * 0.005 })())
}
export function letterPanels(o: PanelStyle): boolean {
  const s = scene()
  const on = readingOrder(panelTargets().map(it => ({ it, r: sceneBoundingRect(it) })))
  if (!on.length) { toast('Put the pictures or graphs of the figure on the page first.'); return false }
  removeItems(s, s.items.filter(it => it.panel))
  const made = on.map((it, i): TextItem => {
    const t = makeText(panelText(i, o.style), { size: pt(o.size), bold: o.bold, family: getState().style.family, color: o.color })
    const r = sceneBoundingRect(it)
    const b = textBounds(t)
    const at: Pt = o.inside ? { x: r.x + pt(1), y: r.y } : { x: Math.max(0, r.x - pt(1)), y: Math.max(0, r.y - b.h + pt(1)) }
    t.pos = at
    centerOrigin(t)
    t.panel = { of: imageId(it), b: [r.x, r.y] }
    return t
  })
  s.items.push(...made)
  selectNew(made)
  capture()
  return true
}
