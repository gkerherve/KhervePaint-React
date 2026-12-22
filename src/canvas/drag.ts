// KhervePaint-React — scientific drawing (Rust + React).
// Copyright (C) 2026 Gwilherm Kerherve. GPL-3.0-or-later: see LICENSE.
//
// Dragging a handle: resize, bend, move a corner, turn. Everything is
// worked out from the item as it was when the drag began, so nothing
// drifts, and Shift keeps the proportions.
import {
  boundingRect, isLine, itemToParent, mapPt, matInvert, matMul, rectCenter, type Item, type LineItem, type Mat, type Pt, type Rect,
} from '../core/paint/paintModel.ts'
import { recenter, scaleItem, touch } from '../app/doc.ts'
import { boxAnchor, handleKind, handlesFor, type Handle } from './editorHelpers.ts'
import { movePoint } from './freehand.ts'

const OPPOSITE: Record<string, string> = { nw: 'se', ne: 'sw', se: 'nw', sw: 'ne', n: 's', s: 'n', e: 'w', w: 'e' }
const TINY = 0.5

// The handles of the picked items; `z` is the zoom (the turning knob keeps
// its distance on the screen).
export function handlesOf(sel: Item[], mode: string | null, bounds: Rect | null, z: number): Handle[] {
  if (!sel.length || mode === 'orbit' || mode === 'crop') return []
  if (sel.length > 1) return bounds ? ['nw', 'ne', 'se', 'sw'].map(role => ({ role, p: boxAnchor(bounds, role) })) : []
  const it = sel[0]
  if (mode === 'points' && it.type === 'path') {
    const m = itemToParent(it)
    return it.cmds.map((c, i) => ({ role: `pt${i}`, p: mapPt(m, { x: c[c.length - 2] as number, y: c[c.length - 1] as number }), round: true }))
  }
  const kind = handleKind(it, false)
  let out = handlesFor(it, kind)
  // Free shapes resize by their box, and move their corners in `points`.
  if (kind === 'polygon' && mode !== 'points') out = boxRoles(it)
  if (kind === 'scale') out = it.type === 'text' ? out : boxRoles(it)
  if (kind !== 'line' && mode !== 'points') out = [...out, knob(it, z)]
  return out
}
const boxRoles = (it: Item): Handle[] => {
  const m = itemToParent(it)
  const r = boundingRect(it)
  return Object.keys(OPPOSITE).map(role => ({ role, p: mapPt(m, boxAnchor(r, role)) }))
}
function knob(it: Item, z: number): Handle {
  const m = itemToParent(it)
  const r = boundingRect(it)
  const top = mapPt(m, { x: r.x + r.w / 2, y: r.y })
  const c = mapPt(m, rectCenter(r))
  const l = Math.hypot(top.x - c.x, top.y - c.y) || 1
  return { role: 'rotate', p: { x: top.x + (top.x - c.x) / l * 24 / z, y: top.y + (top.y - c.y) / l * 24 / z }, round: true }
}

export interface Drag { role: string, items: Item[], base: Item[], bounds: Rect, start: Pt }
export const beginDrag = (role: string, items: Item[], bounds: Rect, start: Pt): Drag => {
  if (items.length === 1) recenter(items[0])
  return { role, items, base: items.map(it => structuredClone(it)), bounds, start }
}

const fixed = (it: Item) => it.type === 'image' || it.type === 'group' && !!(it.solid || it.model || it.reaction || it.symbol)

export function drag(d: Drag, p: Pt, raw: Pt, shift: boolean, snapAngle: boolean): string {
  d.items.forEach((it, i) => {
    for (const k of Object.keys(it)) if (!(k in d.base[i])) delete (it as unknown as Record<string, unknown>)[k]
    Object.assign(it, structuredClone(d.base[i]))
    touch(it)
  })
  if (d.items.length > 1) {
    const anchor = boxAnchor(d.bounds, OPPOSITE[d.role])
    const from = boxAnchor(d.bounds, d.role)
    const k = Math.max(0.02, Math.hypot(p.x - anchor.x, p.y - anchor.y) / Math.max(1e-6, Math.hypot(from.x - anchor.x, from.y - anchor.y)))
    for (const it of d.items) scaleItem(it, k, k, anchor)
    return `${Math.round(k * 100)} %`
  }
  const it = d.items[0]
  const inv = matInvert(itemToParent(it))
  const local = mapPt(inv, p)
  if (d.role === 'rotate') {
    const c = mapPt(itemToParent(it), rectCenter(boundingRect(it)))
    let a = Math.atan2(raw.y - c.y, raw.x - c.x) * 180 / Math.PI + 90
    if (shift || snapAngle) a = Math.round(a / 15) * 15
    it.rotation = ((a + 180) % 360 + 360) % 360 - 180
    return `${it.rotation.toFixed(shift || snapAngle ? 0 : 1)}°`
  }
  if (d.role.startsWith('pt') && it.type === 'path') { it.cmds = movePoint(it.cmds, Number(d.role.slice(2)), local); return '' }
  if (isLine(it)) { dragLine(it, d.role, local, shift); return '' }
  if (it.type === 'polygon' && /^\d+$/.test(d.role)) { it.points = it.points.map((q, i) => (String(i) === d.role ? [local.x, local.y] : q)); return '' }

  const box = it.type === 'rect' || it.type === 'ellipse' || it.type === 'roundrect' || it.type === 'arc'
  const r = box ? { x: it.x, y: it.y, w: it.w, h: it.h } : boundingRect(it)
  const a = boxAnchor(r, OPPOSITE[d.role])
  const m = boxAnchor(r, d.role)
  let sx = /[ew]/.test(d.role) && Math.abs(m.x - a.x) > 1e-6 ? (local.x - a.x) / (m.x - a.x) : 1
  let sy = /[ns]/.test(d.role) && Math.abs(m.y - a.y) > 1e-6 ? (local.y - a.y) / (m.y - a.y) : 1
  const corner = d.role.length === 2
  if (corner && (shift !== fixed(it) || it.type === 'text')) { const k = Math.max(Math.abs(sx), Math.abs(sy)); sx = k; sy = k }
  const min = (v: number, size: number) => Math.max(v, TINY / Math.max(size, 1e-6), 0.01)
  sx = min(sx, r.w); sy = min(sy, r.h)
  const sc: Mat = [sx, 0, 0, sy, a.x - sx * a.x, a.y - sy * a.y]
  if (box) Object.assign(it, { x: a.x + (r.x - a.x) * sx, y: a.y + (r.y - a.y) * sy, w: r.w * sx, h: r.h * sy })
  else if (it.type === 'polygon') it.points = it.points.map(([x, y]) => { const q = mapPt(sc, { x, y }); return [q.x, q.y] })
  else if (it.type === 'path') it.cmds = it.cmds.map(c => c.map((v, i) => (i === 0 ? v : i % 2 ? sc[0] * (v as number) + sc[4] : sc[3] * (v as number) + sc[5])) as typeof c)
  else if (it.type === 'text') {
    const was = mapPt(itemToParent(it), a)
    it.scale = (it.scale || 1) * sx
    const now = mapPt(itemToParent(it), a)
    it.pos = { x: it.pos.x + was.x - now.x, y: it.pos.y + was.y - now.y }
  } else {
    // A group or picture: the stretch goes into its own matrix. Qt's order
    // is turn, then matrix, so for a turned item the stretch is wrapped in
    // the turn: M' = R⁻¹ · S · R · M, about the fixed corner.
    const base = d.base[0]
    const rad = it.rotation * Math.PI / 180
    const [c, s] = [Math.cos(rad), Math.sin(rad)]
    const lin = matMul(matMul([c, -s, s, c, 0, 0], [sx, 0, 0, sy, 0, 0]), [c, s, -s, c, 0, 0])
    it.matrix = matMul(lin, (base.matrix ?? [1, 0, 0, 1, 0, 0]) as Mat)
    const was = mapPt(itemToParent(base), a)
    const now = mapPt(itemToParent(it), a)
    it.pos = { x: base.pos.x + was.x - now.x, y: base.pos.y + was.y - now.y }
  }
  return ''
}

function dragLine(li: LineItem, role: string, local: Pt, shift: boolean): void {
  if (role === 'mid') {
    const mid = { x: (li.x1 + li.x2) / 2, y: (li.y1 + li.y2) / 2 }
    const len = Math.hypot(li.x2 - li.x1, li.y2 - li.y1)
    const off = len > 1e-6 ? Math.abs((li.x2 - li.x1) * (local.y - li.y1) - (li.y2 - li.y1) * (local.x - li.x1)) / len : 0
    if (off < len * 0.015) delete li.bend
    else li.bend = [local.x * 2 - mid.x, local.y * 2 - mid.y]
    return
  }
  const from = role === 'p1' ? { x: li.x2, y: li.y2 } : { x: li.x1, y: li.y1 }
  const p = shift ? straight(from, local) : local
  if (role === 'p1') Object.assign(li, { x1: p.x, y1: p.y })
  else Object.assign(li, { x2: p.x, y2: p.y })
}
// The nearest 15° direction from `a`.
export function straight(a: Pt, p: Pt): Pt {
  const step = Math.PI / 12
  const ang = Math.round(Math.atan2(p.y - a.y, p.x - a.x) / step) * step
  const l = Math.hypot(p.x - a.x, p.y - a.y)
  return { x: a.x + l * Math.cos(ang), y: a.y + l * Math.sin(ang) }
}

// ── smart guides ──
export interface Guide { x?: number, y?: number, from: number, to: number }
// How far to shift `r` so an edge or the middle lines up with another
// object's (or the page's), and the lines to show.
export function lineUp(r: Rect, others: Rect[], tol: number): { dx: number, dy: number, guides: Guide[] } {
  const near = (mine: number[], his: (o: Rect) => number[]) => {
    let best: { d: number, at: number } | null = null
    for (const o of others) for (const v of his(o)) for (const m of mine) if (Math.abs(v - m) <= tol && (!best || Math.abs(v - m) < Math.abs(best.d))) best = { d: v - m, at: v }
    return best
  }
  const xs = (o: Rect) => [o.x, o.x + o.w / 2, o.x + o.w]
  const ys = (o: Rect) => [o.y, o.y + o.h / 2, o.y + o.h]
  const bx = near(xs(r), xs)
  const by = near(ys(r), ys)
  const m = { ...r, x: r.x + (bx?.d ?? 0), y: r.y + (by?.d ?? 0) }
  const guides: Guide[] = []
  if (bx) { const on = [m, ...others.filter(o => xs(o).some(v => Math.abs(v - bx.at) < 1e-3))]; guides.push({ x: bx.at, from: Math.min(...on.map(o => o.y)), to: Math.max(...on.map(o => o.y + o.h)) }) }
  if (by) { const on = [m, ...others.filter(o => ys(o).some(v => Math.abs(v - by.at) < 1e-3))]; guides.push({ y: by.at, from: Math.min(...on.map(o => o.x)), to: Math.max(...on.map(o => o.x + o.w)) }) }
  return { dx: bx?.d ?? 0, dy: by?.d ?? 0, guides }
}
